public class AdvancedParserTest {

    private static int passed = 0;
    private static int total = 0;

    private static ASTNode parse(String input) {
        return new Parser(input).parse();
    }

    private static void test(
            String name, boolean result) {

        total++;

        if (result) {
            passed++;
            System.out.println("PASS: " + name);
        } else {
            System.out.println("FAIL: " + name);
        }
    }

    private static void testInvalid(String input) {

        try {

            parse(input);

            test("Reject " + input, false);

        } catch (IllegalArgumentException e) {

            test("Reject " + input, true);
        }
    }

    public static void main(String[] args) {

        // Test nested fragments
        ASTNode root = parse(
            "(loop(1,5)[x > 0]: "
            + "(opt[y == 1]: i1.C alt i2.C))"
        );

        root.printTree(0);

        test("Root is LOOP",
            root.type == ASTNodeType.LOOP);

        test("Loop minimum",
            "1".equals(root.getAttribute("min")));

        test("Loop maximum",
            "5".equals(root.getAttribute("max")));

        test("Loop guard",
            "x > 0".equals(
                root.getAttribute("guard")
            ));

        test("Loop child count",
            root.children.size() == 1);

        ASTNode opt = root.children.get(0);

        test("Nested OPT",
            opt.type == ASTNodeType.OPT);

        test("OPT guard",
            "y == 1".equals(
                opt.getAttribute("guard")
            ));

        test("OPT child count",
            opt.children.size() == 1);

        ASTNode alt = opt.children.get(0);

        test("Nested ALT",
            alt.type == ASTNodeType.ALT);

        test("ALT branch count",
            alt.children.size() == 2);

        ASTNode first = alt.children.get(0);
        ASTNode second = alt.children.get(1);

        test("First branch is STRICT",
            first.type == ASTNodeType.STRICT);

        test("Second branch is STRICT",
            second.type == ASTNodeType.STRICT);

        test("First interaction",
            first.children.get(0).type
                == ASTNodeType.INTERACTION
            && first.children.get(0).value
                .equals("i1"));

        test("Second interaction",
            second.children.get(0).type
                == ASTNodeType.INTERACTION
            && second.children.get(0).value
                .equals("i2"));

        test("Terminal node",
            first.children.get(1).type
                == ASTNodeType.TERMINAL
            && first.children.get(1).value
                .equals("C"));

        // Test attributes
        ASTNode group = parse(
            "([\"Login Process\"]: i1.C)"
        );

        test("Attribute group",
            group.type == ASTNodeType.GROUP);

        test("Attribute text",
            "\"Login Process\"".equals(
                group.getAttribute("attributes")
            ));

        ASTNode empty = parse("([]: i1.C)");

        test("Empty attributes",
            "".equals(
                empty.getAttribute("attributes")
            ));

        ASTNode normal = parse("(i1.C)");

        test("No attributes",
            normal.getAttribute("attributes")
                == null);

        ASTNode multiple = parse(
            "([\"Example\", invariant[x > 0]]: i1.C)"
        );

        test("Nested attribute brackets",
            "\"Example\", invariant[x > 0]"
                .equals(
                    multiple.getAttribute("attributes")
                ));

        // Test complex guards
        ASTNode guard = parse(
            "(opt[(x > 0) && (y < 5)]: i1.C)"
        );

        test("Complex guard",
            "(x > 0) && (y < 5)".equals(
                guard.getAttribute("guard")
            ));

        ASTNode guardedAlt = parse(
            "i1.C alt [f(a,b), g(c,d)] i2.C"
        );

        test("ALT first complex guard",
            "f(a,b)".equals(
                guardedAlt.getAttribute("guard1")
            ));

        test("ALT second complex guard",
            "g(c,d)".equals(
                guardedAlt.getAttribute("guard2")
            ));

        // Invalid expressions
        testInvalid("i1.C alt [x,y,z] i2.C");
        testInvalid("i1.C alt [,y] i2.C");
        testInvalid("i1.C alt [x,] i2.C");
        testInvalid("i1.C alt [x] i2.C");

        testInvalid("(opt[([)]]: i1.C)");
        testInvalid("(opt[(x > 0]: i1.C)");

        testInvalid("([\"Login\"] i1.C)");
        testInvalid("([\"Login\"]: i1.C");

        testInvalid("(loop(1,5): (neg: i1.C)");
        testInvalid("i1.C)");
        testInvalid("i1 seq .C");
        testInvalid("ref");
        testInvalid("");

        System.out.println("----------------");

        System.out.println(
            "Passed: " + passed + "/" + total
        );
    }
}