public class DiagramModelTest {

    private static int passed = 0;
    private static int total = 0;

    private static void check(String name, boolean result) {
        total++;

        if (result) {
            passed++;
            System.out.println("PASS: " + name);
        } else {
            System.out.println("FAIL: " + name);
        }
    }

    public static void main(String[] args) {

        DiagramModel model =
            new DiagramModel("SD1", "Login Sequence");

        Lifeline user =
            new Lifeline("L1", "user", "User");

        Lifeline server =
            new Lifeline("L2", "server", "Server");

        model.addLifeline(user);
        model.addLifeline(server);

        Message m1 = new Message(
            "M1", "i1", "L1", "L2",
            "login()", MessageType.SYNCHRONOUS
        );

        Message m2 = new Message(
            "M2", "i2", "L2", "L1",
            "success", MessageType.REPLY
        );

        Message m3 = new Message(
            "M3", "i3", "L2", "L2",
            "validate()", MessageType.SYNCHRONOUS
        );

        model.addMessage(m1);
        model.addMessage(m2);
        model.addMessage(m3);

        CombinedFragment loop =
            new CombinedFragment("F1", FragmentType.LOOP);

        loop.setAttribute("min", "1");
        loop.setAttribute("max", "5");

        FragmentOperand loopOperand =
            new FragmentOperand("O1", "x > 0");

        loopOperand.addElement("M3");
        loop.addOperand(loopOperand);

        model.addFragment(loop);

        CombinedFragment alt =
            new CombinedFragment("F2", FragmentType.ALT);

        FragmentOperand operand1 =
            new FragmentOperand("O2", "valid");

        operand1.addElement("F1");
        operand1.addElement("M2");

        FragmentOperand operand2 =
            new FragmentOperand("O3", "else");

        alt.addOperand(operand1);
        alt.addOperand(operand2);

        model.addFragment(alt);

        model.addRootElement("M1");
        model.addRootElement("F2");

        check("Diagram ID", model.id.equals("SD1"));
        check("Diagram name", model.name.equals("Login Sequence"));
        check("Lifeline count", model.lifelines.size() == 2);
        check("Message count", model.messages.size() == 3);
        check("Fragment count", model.fragments.size() == 2);

        check("Get lifeline", model.getLifeline("L1") == user);
        check("Get message", model.getMessage("M1") == m1);
        check("Get fragment", model.getFragment("F1") == loop);

        check("Display name",
            user.getDisplayName().equals("user : User"));

        check("Message type",
            m1.type == MessageType.SYNCHRONOUS);

        check("Normal message", !m1.isSelfMessage());
        check("Self message", m3.isSelfMessage());

        check("Loop minimum",
            loop.getAttribute("min").equals("1"));

        check("Loop maximum",
            loop.getAttribute("max").equals("5"));

        check("Loop guard",
            loopOperand.guard.equals("x > 0"));

        check("ALT operand count", alt.operands.size() == 2);

        check("Nested fragment",
            operand1.elementIds.get(0).equals("F1"));

        check("Root element count",
            model.rootElementIds.size() == 2);

        check("Root element order",
            model.rootElementIds.get(0).equals("M1")
            && model.rootElementIds.get(1).equals("F2"));

        check("UML label",
            FragmentType.LOOP.getUmlLabel().equals("loop"));

        boolean duplicateRejected = false;

        try {
            model.addMessage(m1);
        } catch (IllegalArgumentException e) {
            duplicateRejected = true;
        }

        check("Duplicate message rejected", duplicateRejected);

        boolean unknownRejected = false;

        try {
            model.addRootElement("UNKNOWN");
        } catch (IllegalArgumentException e) {
            unknownRejected = true;
        }

        check("Unknown element rejected", unknownRejected);

        System.out.println("\n====================");
        model.printModel();
        System.out.println("====================");

        System.out.println(
            "\nPassed: " + passed + "/" + total
        );

        if (passed != total) {
            throw new AssertionError("Diagram model tests failed");
        }
    }
}