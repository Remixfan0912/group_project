import java.util.List;

public class Main {

    public static void main(String[] args) {

        String[] inputs = {

            // Previous tests
            "i1.i2.C",
            "(i1.C) alt (i2.C)",
            "(i1.C) par (i2.C)",
            "i1 strict i2.C",
            "i1 seq i2.C",
            "(i1.C) >> (i2.C)",
            "ref A",
            "◉",
            "©",
            "i1 @ C",

            // New tests
            "(neg: i1.C)",
            "(critical: i1.C)",
            "(opt[x >= 10]: i1.C)",
            "(break[x == 0]: i1.C)",
            "(assert[x != 0]: i1.C)",
            "(ignore[i1,i2]: i3.C)",
            "(consider[i1,i2]: i3.C)",
            "(loop(0,5): i1.C)",
            "(loop[x > 0]: i1.C)",
            "(loop(1,5)[x > 0]: i1.C)",
            "i1.C alt [x > 0, x <= 0] i2.C",
            "\"Login SD\"",
            "([\"Login SD\"]: i1.C)",
            "0",
            "\"Unclosed string"
        };

        int[] expected = {

            // Previous tests
            6, 12, 12, 6, 6,
            12, 3, 2, 2, -1,

            // New tests
            8, 8, 13, 13, 13,
            13, 13, 13, 13, 18,
            17, 2, 10, 2, -1
        };

        int passed = 0;

        for (int i = 0; i < inputs.length; i++) {

            System.out.println("Test " + (i + 1));
            System.out.println("Input: " + inputs[i]);

            boolean success;

            try {

                List<Token> tokens =
                    Tokenizer.tokenize(inputs[i]);

                for (Token token : tokens) {
                    System.out.println(token);
                }

                System.out.println(
                    "Expected: " + expected[i]
                );

                System.out.println(
                    "Actual: " + tokens.size()
                );

                success = tokens.size() == expected[i];

            } catch (IllegalArgumentException e) {

                System.out.println(e.getMessage());

                success = expected[i] == -1;
            }

            if (success) {
                System.out.println("PASS");
                passed++;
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