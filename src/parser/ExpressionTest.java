public class ExpressionTest {

    public static void main(String[] args) {

        String[] inputs = {

            // Terminal symbols
            "0",
            "◉",
            "C",
            "©",

            // Basic sequencing
            "i1.C",
            "i1.i2.C",
            "i1 strict i2.C",
            "i1 seq i2.C",
            "i1 seq i2 seq i3.C",

            // Chain expressions
            "i1.C alt i2.C",
            "i1.C par i2.C",
            "i1.C >> i2.C",
            "i1.C alt i2.C alt i3.C",

            // Interaction reference
            "ref A",

            // Nested expressions
            "(i1.C)",
            "((i1.C) alt (i2.C))",
            "i1.((i2.C) par (i3.C))",

            // Invalid expressions
            "i1",
            "i1.",
            "(i1.C",
            "i1.C alt",
            "i1.C i2.C",
            "5",
            "i1.C alt i2.C par i3.C"
        };

        int passed = 0;

        for (int i = 0; i < inputs.length; i++) {

            System.out.println("Test " + (i + 1));
            System.out.println("Input: " + inputs[i]);

            boolean expectedValid = i < 17;
            boolean success;

            try {

                Parser parser = new Parser(
                    Tokenizer.tokenize(inputs[i])
                );

                ASTNode root = parser.parse();

                root.printTree(0);

                success = expectedValid;

            } catch (IllegalArgumentException e) {

                System.out.println(
                    "Error: " + e.getMessage()
                );

                success = !expectedValid;
            }

            if (success) {
                passed++;
                System.out.println("PASS");
            } else {
                System.out.println("FAIL");
            }

            System.out.println("----------------");
        }

        System.out.println(
            "Passed: " + passed + "/" + inputs.length
        );
    }
}