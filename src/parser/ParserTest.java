public class ParserTest {

    private static int passed = 0;
    private static int total = 0;

    private static void test(String name, boolean result) {

        total++;

        if (result) {
            passed++;
            System.out.println("PASS: " + name);
        } else {
            System.out.println("FAIL: " + name);
        }
    }

    public static void main(String[] args) {

        Parser parser = new Parser(
            Tokenizer.tokenize("i1.C")
        );

        // Test 1: peek
        test("peek()",
            parser.peek().value.equals("i1"));

        // Test 2: check
        test("check()",
            parser.check(TokenType.IDENTIFIER));

        // Test 3: check does not consume
        test("check() keeps position",
            parser.peek().value.equals("i1"));

        // Test 4: advance
        test("advance() returns i1",
            parser.advance().value.equals("i1"));

        // Test 5: current token is DOT
        test("advance() moves position",
            parser.check(TokenType.DOT));

        // Test 6: unsuccessful match
        test("match() wrong type",
            !parser.match(TokenType.ALT));

        // Test 7: unsuccessful match keeps position
        test("match() keeps position on failure",
            parser.check(TokenType.DOT));

        // Test 8: successful match
        test("match() correct type",
            parser.match(TokenType.DOT));

        // Test 9: expect
        test("expect()",
            parser.expect(TokenType.TERMINAL)
                  .value.equals("C"));

        // Test 10: EOF
        test("isAtEnd()",
            parser.isAtEnd());

        // Test 11: advance at EOF
        test("advance() at EOF",
            parser.advance().type == TokenType.EOF
            && parser.isAtEnd());

        // Test 12: syntax error
        Parser invalidParser = new Parser(
            Tokenizer.tokenize("i1.C")
        );

        try {

            invalidParser.expect(TokenType.LPAREN);

            test("expect() reports error", false);

        } catch (IllegalArgumentException e) {

            System.out.println(
                "Caught error: " + e.getMessage()
            );

            test("expect() reports error", true);
        }

        System.out.println("----------------");

        System.out.println(
            "Passed: " + passed + "/" + total
        );
    }
}