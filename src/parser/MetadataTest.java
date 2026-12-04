public class MetadataTest {

    private static int passed = 0;
    private static int total = 0;

    private static void check(
            String name, boolean result) {

        total++;

        if (result) {
            passed++;
            System.out.println("PASS: " + name);
        } else {
            System.out.println("FAIL: " + name);
        }
    }

    private static void expectError(
            String name, Runnable action) {

        boolean rejected = false;

        try {
            action.run();
        } catch (IllegalArgumentException e) {
            rejected = true;
        }

        check(name, rejected);
    }

    public static void main(String[] args) {

        MetadataRegistry registry =
            new MetadataRegistry();

        registry.addLifeline(
            new Lifeline("L1", "user", "User")
        );

        registry.addLifeline(
            new Lifeline("L2", "server", "Server")
        );

        registry.addInteraction(
            new InteractionMetadata(
                "i1", "L1", "L2",
                "login()", MessageType.SYNCHRONOUS
            )
        );

        registry.addInteraction(
            new InteractionMetadata(
                "i2", "L2", "L1",
                "success", MessageType.REPLY
            )
        );

        registry.addInteraction(
            new InteractionMetadata(
                "i3", "L2", "L2",
                "validate()", MessageType.SYNCHRONOUS
            )
        );

        registry.addInteraction(
            new InteractionMetadata(
                "i4", null, "L1",
                "external()", MessageType.FOUND
            )
        );

        registry.addInteraction(
            new InteractionMetadata(
                "i5", "L2", null,
                "notify()", MessageType.LOST
            )
        );

        Message m1 = registry.createMessage("i1", "M1");
        Message m2 = registry.createMessage("i1", "M2");
        Message m3 = registry.createMessage("i3", "M3");
        Message m4 = registry.createMessage("i4", "M4");
        Message m5 = registry.createMessage("i5", "M5");

        check("Lifeline lookup",
            registry.getLifeline("L1") != null);

        check("Interaction lookup",
            registry.getInteraction("i1") != null);

        check("Message ID", m1.id.equals("M1"));

        check("Interaction ID",
            m1.interactionId.equals("i1"));

        check("Sender", m1.senderId.equals("L1"));

        check("Receiver", m1.receiverId.equals("L2"));

        check("Label", m1.label.equals("login()"));

        check("Message type",
            m1.type == MessageType.SYNCHRONOUS);

        check("Repeated interaction",
            m1.interactionId.equals(m2.interactionId)
            && !m1.id.equals(m2.id));

        check("Self message", m3.isSelfMessage());

        check("Found message",
            m4.senderId == null
            && m4.type == MessageType.FOUND);

        check("Lost message",
            m5.receiverId == null
            && m5.type == MessageType.LOST);

        check("Found is not self message",
            !m4.isSelfMessage());

        check("Lost is not self message",
            !m5.isSelfMessage());

        expectError("Missing metadata", () ->
            registry.createMessage("UNKNOWN", "M6")
        );

        expectError("Duplicate lifeline", () ->
            registry.addLifeline(
                new Lifeline("L1", "test", "Test")
            )
        );

        expectError("Duplicate interaction", () ->
            registry.addInteraction(
                new InteractionMetadata(
                    "i1", "L1", "L2",
                    "test()", MessageType.REPLY
                )
            )
        );

        expectError("Unknown sender", () ->
            registry.addInteraction(
                new InteractionMetadata(
                    "i6", "UNKNOWN", "L2",
                    "test()", MessageType.SYNCHRONOUS
                )
            )
        );

        expectError("Unknown receiver", () ->
            registry.addInteraction(
                new InteractionMetadata(
                    "i7", "L1", "UNKNOWN",
                    "test()", MessageType.SYNCHRONOUS
                )
            )
        );

        expectError("Invalid found message", () ->
            registry.addInteraction(
                new InteractionMetadata(
                    "i8", "L1", "L2",
                    "test()", MessageType.FOUND
                )
            )
        );

        expectError("Invalid lost message", () ->
            registry.addInteraction(
                new InteractionMetadata(
                    "i9", "L1", "L2",
                    "test()", MessageType.LOST
                )
            )
        );

        DiagramModel model =
            new DiagramModel("SD1", "Metadata Test");

        registry.copyLifelinesTo(model);

        check("Copy lifelines",
            model.lifelines.size() == 2);

        model.addMessage(m1);
        model.addMessage(m2);

        check("Add generated messages",
            model.messages.size() == 2);

        System.out.println(
            "\nPassed: " + passed + "/" + total
        );

        if (passed != total) {
            throw new AssertionError(
                "Metadata tests failed"
            );
        }
    }
}