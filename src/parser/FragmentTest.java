public class FragmentTest {

    private static int passed = 0;
    private static int total = 0;

    private static void test(
            String input,
            ASTNodeType expectedType,
            String key,
            String expectedValue) {

        total++;

        System.out.println("Input: " + input);

        try {

            ASTNode root =
                new Parser(input).parse();

            root.printTree(0);

            boolean success =
                root.type == expectedType;

            if (key != null) {

                success = success
                    && expectedValue.equals(
                        root.getAttribute(key)
                    );
            }

            if (success) {
                passed++;
                System.out.println("PASS");
            } else {
                System.out.println("FAIL");
            }

        } catch (IllegalArgumentException e) {

            System.out.println(
                "FAIL: " + e.getMessage()
            );
        }

        System.out.println("----------------");
    }

    private static void testInvalid(String input) {

        total++;

        System.out.println("Input: " + input);

        try {

            new Parser(input).parse();

            System.out.println("FAIL");

        } catch (IllegalArgumentException e) {

            passed++;

            System.out.println(
                "Expected error: " + e.getMessage()
            );

            System.out.println("PASS");
        }

        System.out.println("----------------");
    }

    public static void main(String[] args) {

        test("(neg: i1.C)",
            ASTNodeType.NEG, null, null);

        test("(critical: i1.C)",
            ASTNodeType.CRITICAL, null, null);

        test("(opt[x > 0]: i1.C)",
            ASTNodeType.OPT, "guard", "x > 0");

        test("(break[x == 0]: i1.C)",
            ASTNodeType.BREAK, "guard", "x == 0");

        test("(assert[x != 0]: i1.C)",
            ASTNodeType.ASSERT, "guard", "x != 0");

        test("(ignore[i1,i2]: i3.C)",
            ASTNodeType.IGNORE,
            "interactions", "i1,i2");

        test("(consider[i1,i2]: i3.C)",
            ASTNodeType.CONSIDER,
            "interactions", "i1,i2");

        test("(loop: i1.C)",
            ASTNodeType.LOOP, null, null);

        test("(loop(5): i1.C)",
            ASTNodeType.LOOP, "max", "5");

        test("(loop(0,5): i1.C)",
            ASTNodeType.LOOP, "min", "0");

        test("(loop[x > 0]: i1.C)",
            ASTNodeType.LOOP, "guard", "x > 0");

        test("(loop(1,5)[x > 0]: i1.C)",
            ASTNodeType.LOOP, "max", "5");

        test("i1.C alt [x > 0, x <= 0] i2.C",
            ASTNodeType.ALT, "guard1", "x > 0");

        test("i1.C alt [x > 0, x <= 0] i2.C",
            ASTNodeType.ALT, "guard2", "x <= 0");

        test("(loop(1,5): (opt[x > 0]: i1.C))",
            ASTNodeType.LOOP, "max", "5");

        // Invalid expressions

        testInvalid("(opt: i1.C)");
        testInvalid("(neg i1.C)");
        testInvalid("(loop(1,): i1.C)");
        testInvalid("(ignore[]: i1.C)");
        testInvalid("(opt[]: i1.C)");
        testInvalid("(critical: i1.C");
        testInvalid("i1.C alt [x > 0] i2.C");

        System.out.println(
            "Passed: " + passed + "/" + total
        );
    }
}