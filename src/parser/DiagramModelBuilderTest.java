import java.util.List;

public class DiagramModelBuilderTest {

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

    private static MetadataRegistry createMetadata() {

        MetadataRegistry metadata =
            new MetadataRegistry();

        metadata.addLifeline(
            new Lifeline("L1", "user", "User")
        );

        metadata.addLifeline(
            new Lifeline("L2", "server", "Server")
        );

        metadata.addInteraction(
            new InteractionMetadata(
                "i1", "L1", "L2",
                "login()", MessageType.SYNCHRONOUS
            )
        );

        metadata.addInteraction(
            new InteractionMetadata(
                "i2", "L2", "L1",
                "success", MessageType.REPLY
            )
        );

        metadata.addInteraction(
            new InteractionMetadata(
                "i3", "L2", "L2",
                "validate()", MessageType.SYNCHRONOUS
            )
        );

        return metadata;
    }

    private static DiagramModel build(String source) {

        ASTNode root = new Parser(source).parse();

        DiagramModelBuilder builder =
            new DiagramModelBuilder(createMetadata());

        return builder.build("SD1", "Test", root);
    }

    public static void main(String[] args) {

        DiagramModel a = build("i1.i2.C");

        check("Basic message count",
            a.messages.size() == 2);

        check("Lifeline count",
            a.lifelines.size() == 2);

        check("Message order",
            a.rootElementIds.equals(
                List.of("M1", "M2")
            ));

        check("Message label",
            a.getMessage("M1").label.equals("login()"));

        check("Reply message",
            a.getMessage("M2").type == MessageType.REPLY);

        DiagramModel b = build("i1.i2.i1.C");

        check("Repeated interaction count",
            b.messages.size() == 3);

        check("Repeated interaction IDs",
            b.getMessage("M1").interactionId.equals(
                b.getMessage("M3").interactionId
            ));

        check("Unique message IDs",
            !b.getMessage("M1").id.equals(
                b.getMessage("M3").id
            ));

        DiagramModel c =
            build("i1.C alt [x > 0, x <= 0] i2.C");

        CombinedFragment alt = c.getFragment("F1");

        check("ALT type",
            alt.type == FragmentType.ALT);

        check("ALT operand count",
            alt.operands.size() == 2);

        check("ALT first guard",
            "x > 0".equals(alt.operands.get(0).guard));

        check("ALT second guard",
            "x <= 0".equals(alt.operands.get(1).guard));

        check("ALT root element",
            c.rootElementIds.equals(List.of("F1")));

        DiagramModel d =
            build("(loop(1,5)[x > 0]: i1.C)");

        CombinedFragment loop = d.getFragment("F1");

        check("LOOP type",
            loop.type == FragmentType.LOOP);

        check("LOOP minimum",
            "1".equals(loop.getAttribute("min")));

        check("LOOP maximum",
            "5".equals(loop.getAttribute("max")));

        check("LOOP guard",
            "x > 0".equals(loop.operands.get(0).guard));

        DiagramModel e =
            build("(i1.C) par (i2.C)");

        check("PAR type",
            e.getFragment("F1").type == FragmentType.PAR);

        check("PAR operand count",
            e.getFragment("F1").operands.size() == 2);

        DiagramModel f = build(
            "(loop(1,5): (i1.C) alt (i2.C))"
        );

        check("Nested fragment count",
            f.fragments.size() == 2);

        check("Nested fragment reference",
            f.getFragment("F1")
                .operands.get(0)
                .elementIds.equals(List.of("F2")));

        check("Nested ALT type",
            f.getFragment("F2").type == FragmentType.ALT);

    DiagramModel g = build("i1 seq i2.C");

    check("SEQ message count",
        g.messages.size() == 2);

    check("SEQ fragment count",
        g.fragments.size() == 1);

    check("SEQ fragment type",
        g.getFragment("F1").type == FragmentType.SEQ);

    check("SEQ operand count",
        g.getFragment("F1").operands.size() == 2);

    check("SEQ root element",
        g.rootElementIds.equals(List.of("F1")));

    check("SEQ first operand",
        g.getFragment("F1").operands.get(0)
            .elementIds.equals(List.of("M1")));

    check("SEQ second operand",
        g.getFragment("F1").operands.get(1)
            .elementIds.equals(List.of("M2")));

    DiagramModel strictModel =
        build("i1 strict i2.C");

    check("STRICT message count",
        strictModel.messages.size() == 2);

    check("STRICT fragment count",
        strictModel.fragments.size() == 1);

    check("STRICT fragment type",
        strictModel.getFragment("F1").type
            == FragmentType.STRICT);

    check("STRICT operand count",
        strictModel.getFragment("F1")
            .operands.size() == 2);

    check("STRICT root element",
        strictModel.rootElementIds.equals(List.of("F1")));

    check("STRICT first operand",
        strictModel.getFragment("F1").operands.get(0)
            .elementIds.equals(List.of("M1")));

    check("STRICT second operand",
        strictModel.getFragment("F1").operands.get(1)
            .elementIds.equals(List.of("M2")));

        DiagramModel h =
            build("(i1.C) >> (i2.C)");

        check("CHAIN message order",
            h.rootElementIds.equals(
                List.of("M1", "M2")
            ));

        DiagramModel i = build("ref Login");

        check("Reference count",
            i.references.size() == 1);

        check("Reference name",
            i.getReference("R1").name.equals("Login"));

        check("Reference root element",
            i.rootElementIds.equals(List.of("R1")));

        DiagramModel j = build("i3.C");

        check("Self message",
            j.getMessage("M1").isSelfMessage());

        DiagramModel k = build("C");

        check("Empty terminal",
            k.rootElementIds.isEmpty());

        DiagramModel l =
            build("(ignore[i1,i2]: i3.C)");

        check("IGNORE attributes",
            "i1,i2".equals(
                l.getFragment("F1")
                    .getAttribute("interactions")
            ));

        check("Original AST preserved",
            l.sourceAST.type == ASTNodeType.IGNORE);

        boolean missingRejected = false;

        try {
            build("unknown.C");
        } catch (IllegalArgumentException ex) {
            missingRejected = true;
        }

        check("Missing metadata rejected",
            missingRejected);

        System.out.println(
            "\nPassed: " + passed + "/" + total
        );

        if (passed != total) {
            throw new AssertionError(
                "Builder tests failed"
            );
        }
    }
}