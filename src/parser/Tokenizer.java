import java.util.ArrayList;
import java.util.List;

public class Tokenizer {

    public static List<Token> tokenize(String input) {

        List<Token> tokens = new ArrayList<>();

        int i = 0;

        while (i < input.length()) {

            char ch = input.charAt(i);

            // Skip whitespace
            if (Character.isWhitespace(ch)) {
                i++;
                continue;
            }

            // Read quoted strings
            if (ch == '"') {

                int start = i;
                i++;

                while (i < input.length()
                        && input.charAt(i) != '"') {
                    i++;
                }

                if (i >= input.length()) {
                    throw new IllegalArgumentException(
                        "Unclosed string at position " + start
                    );
                }

                i++;

                tokens.add(new Token(
                    TokenType.STRING,
                    input.substring(start, i),
                    start
                ));

                continue;
            }

            // Read chain operator
            if (input.startsWith(">>", i)) {

                tokens.add(new Token(
                    TokenType.CHAIN, ">>", i
                ));

                i += 2;
                continue;
            }

            // Read two-character operators
            if (i + 1 < input.length()) {

                String op = input.substring(i, i + 2);

                if (op.equals("==")
                        || op.equals("!=")
                        || op.equals(">=")
                        || op.equals("<=")
                        || op.equals("&&")
                        || op.equals("||")) {

                    tokens.add(new Token(
                        TokenType.OPERATOR, op, i
                    ));

                    i += 2;
                    continue;
                }
            }

            // Read single-character symbols
            TokenType symbol = getSymbolType(ch);

            if (symbol != null) {

                tokens.add(new Token(
                    symbol, String.valueOf(ch), i
                ));

                i++;
                continue;
            }

            // Read single-character operators
            if ("=+-*/%!&|".indexOf(ch) >= 0) {

                tokens.add(new Token(
                    TokenType.OPERATOR,
                    String.valueOf(ch),
                    i
                ));

                i++;
                continue;
            }

            // Read identifiers, keywords and numbers
            if (Character.isLetterOrDigit(ch)
                    || ch == '_') {

                int start = i;

                while (i < input.length()) {

                    char current = input.charAt(i);

                    if (!Character.isLetterOrDigit(current)
                            && current != '_') {
                        break;
                    }

                    i++;
                }

                String word = input.substring(start, i);

                tokens.add(new Token(
                    getWordType(word),
                    word,
                    start
                ));

                continue;
            }

            // Report invalid characters
            throw new IllegalArgumentException(
                "Unexpected character '" + ch
                + "' at position " + i
            );
        }

        // Mark the end of input
        tokens.add(new Token(
            TokenType.EOF, "", input.length()
        ));

        return tokens;
    }

    private static TokenType getSymbolType(char ch) {

        switch (ch) {

            case '.': return TokenType.DOT;
            case '(': return TokenType.LPAREN;
            case ')': return TokenType.RPAREN;
            case '[': return TokenType.LBRACKET;
            case ']': return TokenType.RBRACKET;
            case '<': return TokenType.LANGLE;
            case '>': return TokenType.RANGLE;
            case ',': return TokenType.COMMA;
            case ':': return TokenType.COLON;

            case '◉':
            case '©':
                return TokenType.TERMINAL;

            default:
                return null;
        }
    }

    private static TokenType getWordType(String word) {

        switch (word) {

            case "strict": return TokenType.STRICT;
            case "seq": return TokenType.SEQ;
            case "alt": return TokenType.ALT;
            case "par": return TokenType.PAR;
            case "loop": return TokenType.LOOP;
            case "opt": return TokenType.OPT;
            case "break": return TokenType.BREAK;
            case "neg": return TokenType.NEG;
            case "critical": return TokenType.CRITICAL;
            case "assert": return TokenType.ASSERT;
            case "ignore": return TokenType.IGNORE;
            case "consider": return TokenType.CONSIDER;
            case "ref": return TokenType.REF;

            case "C":
                return TokenType.TERMINAL;

            default:

                if (word.matches("\\d+")) {
                    return TokenType.NUMBER;
                }

                return TokenType.IDENTIFIER;
        }
    }
}