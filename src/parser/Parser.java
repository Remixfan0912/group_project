import java.util.List;
import java.util.ArrayDeque;
import java.util.Deque;

public class Parser {

    private final List<Token> tokens;
    private final String source;
    private int current = 0;

    public Parser(List<Token> tokens) {
        this.tokens = tokens;
        this.source = null;
    }

    public Parser(String source) {
        this.source = source;
        this.tokens = Tokenizer.tokenize(source);
    }

    // Check whether the end of input is reached
    public boolean isAtEnd() {
        return peek().type == TokenType.EOF;
    }

    // Look at the current token
    public Token peek() {
        return tokens.get(current);
    }

    // Consume the current token
    public Token advance() {

        Token token = peek();

        if (!isAtEnd()) {
            current++;
        }

        return token;
    }

    // Check the current token type
    public boolean check(TokenType type) {
        return peek().type == type;
    }

    // Consume the token if its type matches
    public boolean match(TokenType type) {

        if (check(type)) {
            advance();
            return true;
        }

        return false;
    }

    // Require a specific token type
    public Token expect(TokenType type) {

        if (check(type)) {
            return advance();
        }

        throw new IllegalArgumentException(
            "Expected " + type
            + " but found " + peek().type
            + " at position " + peek().position
        );
    }

    public ASTNode parse() {

        ASTNode root = parseExpr();

        expect(TokenType.EOF);

        return root;
    }

    private ASTNode parseExpr() {

        ASTNode first = parseS();

        return parseChain(first);
    }

    private ASTNode parseChain(ASTNode first) {

        ASTNodeType nodeType;

        if (check(TokenType.ALT)) {
            nodeType = ASTNodeType.ALT;

        } else if (check(TokenType.PAR)) {
            nodeType = ASTNodeType.PAR;

        } else if (check(TokenType.CHAIN)) {
            nodeType = ASTNodeType.CHAIN;

        } else {
            return first;
        }

        Token operator = advance();

        ASTNode node = new ASTNode(
            nodeType,
            operator.value,
            operator.position
        );

        node.addChild(first);

        // Optional guards for ALT
        if (operator.type == TokenType.ALT
                && match(TokenType.LBRACKET)) {

            node.setAttribute(
                "guard1",
                readCondition(TokenType.COMMA)
            );

            expect(TokenType.COMMA);

            node.setAttribute(
                "guard2",
                readAltSecondGuard()
            );

            expect(TokenType.RBRACKET);
        }

        node.addChild(parseS());

        while (match(operator.type)) {
            node.addChild(parseS());
        }

        return node;
    }

    private ASTNode parseS() {

        // Completion and continuation
        if (check(TokenType.TERMINAL)
                || (check(TokenType.NUMBER)
                && peek().value.equals("0"))) {

            Token token = advance();

            return new ASTNode(
                ASTNodeType.TERMINAL,
                token.value,
                token.position
            );
        }

        // Interaction reference
        if (match(TokenType.REF)) {

            Token name = expect(TokenType.IDENTIFIER);

            return new ASTNode(
                ASTNodeType.REF,
                name.value,
                name.position
            );
        }

        // Parenthesized expression or combined fragment
        if (check(TokenType.LPAREN)) {

            Token opening = advance();

            if (isCombinedFragment()) {
                return parseCombinedFragment();
            }

            ASTNode group = new ASTNode(
                ASTNodeType.GROUP,
                "",
                opening.position
            );

            // Optional attributes
            if (match(TokenType.LBRACKET)) {

                String attributes = "";

                if (!check(TokenType.RBRACKET)) {

                    attributes = readCondition(
                        TokenType.RBRACKET
                    );
                }

                expect(TokenType.RBRACKET);
                expect(TokenType.COLON);

                group.setAttribute(
                    "attributes",
                    attributes
                );
            }

            group.addChild(parseExpr());

            expect(TokenType.RPAREN);

            return group;
        }

        // Interaction sequence
        if (check(TokenType.IDENTIFIER)) {

            ASTNode interactions = parseIss();

            if (!check(TokenType.DOT)
                    && !check(TokenType.STRICT)) {

                throw new IllegalArgumentException(
                    "Expected DOT or STRICT at position "
                    + peek().position
                );
            }

            Token operator = advance();

            ASTNode strict = new ASTNode(
                ASTNodeType.STRICT,
                operator.value,
                operator.position
            );

            strict.addChild(interactions);
            strict.addChild(parseS());

            return strict;
        }

        // Invalid expression
        throw new IllegalArgumentException(
            "Unexpected token " + peek().type
            + " at position " + peek().position
        );
    }

    private ASTNode parseIss() {

        Token first = expect(TokenType.IDENTIFIER);

        ASTNode interaction = new ASTNode(
            ASTNodeType.INTERACTION,
            first.value,
            first.position
        );

        if (!check(TokenType.SEQ)) {
            return interaction;
        }

        Token operator = advance();

        ASTNode seq = new ASTNode(
            ASTNodeType.SEQ,
            operator.value,
            operator.position
        );

        seq.addChild(interaction);

        do {

            Token next = expect(TokenType.IDENTIFIER);

            seq.addChild(new ASTNode(
                ASTNodeType.INTERACTION,
                next.value,
                next.position
            ));

        } while (match(TokenType.SEQ));

        return seq;
    }

    private String readCondition(TokenType endType) {

        int start = peek().position;

        Deque<TokenType> stack =
            new ArrayDeque<>();

        StringBuilder result =
            new StringBuilder();

        while (!isAtEnd()) {

            Token token = peek();

            // Stop at the required delimiter
            if (stack.isEmpty()
                    && token.type == endType) {
                break;
            }

            // Opening delimiters
            if (token.type == TokenType.LPAREN) {

                stack.push(TokenType.RPAREN);

            } else if (token.type == TokenType.LBRACKET) {

                stack.push(TokenType.RBRACKET);

            // Closing delimiters
            } else if (token.type == TokenType.RPAREN
                    || token.type == TokenType.RBRACKET) {

                if (stack.isEmpty()
                        || stack.pop() != token.type) {

                    throw new IllegalArgumentException(
                        "Mismatched delimiter at position "
                        + token.position
                    );
                }
            }

            if (result.length() > 0) {
                result.append(" ");
            }

            result.append(advance().value);
        }

        if (result.length() == 0
                || !stack.isEmpty()
                || isAtEnd()) {

            throw new IllegalArgumentException(
                "Invalid or incomplete condition at position "
                + start
            );
        }

        if (source != null) {

            return source.substring(
                start, peek().position
            ).trim();
        }

        return result.toString();
    }

    private String parseGuard() {

        expect(TokenType.LBRACKET);

        String guard = readCondition(
            TokenType.RBRACKET
        );

        expect(TokenType.RBRACKET);

        return guard;
    }

    private boolean isCombinedFragment() {

        switch (peek().type) {

            case NEG:
            case CRITICAL:
            case OPT:
            case BREAK:
            case ASSERT:
            case IGNORE:
            case CONSIDER:
            case LOOP:
                return true;

            default:
                return false;
        }
    }

    private ASTNode parseCombinedFragment() {

        Token keyword = advance();

        ASTNodeType nodeType =
            ASTNodeType.valueOf(keyword.type.name());

        ASTNode node = new ASTNode(
            nodeType,
            keyword.value,
            keyword.position
        );

        switch (keyword.type) {

            case NEG:
            case CRITICAL:
                break;

            case OPT:
            case BREAK:
            case ASSERT:

                node.setAttribute(
                    "guard", parseGuard()
                );

                break;

            case IGNORE:
            case CONSIDER:

                expect(TokenType.LBRACKET);

                StringBuilder interactions =
                    new StringBuilder();

                interactions.append(
                    expect(TokenType.IDENTIFIER).value
                );

                while (match(TokenType.COMMA)) {

                    interactions.append(",");

                    interactions.append(
                        expect(TokenType.IDENTIFIER).value
                    );
                }

                expect(TokenType.RBRACKET);

                node.setAttribute(
                    "interactions",
                    interactions.toString()
                );

                break;

            case LOOP:

                if (match(TokenType.LPAREN)) {

                    Token first = expect(
                        TokenType.NUMBER
                    );

                    if (match(TokenType.COMMA)) {

                        node.setAttribute(
                            "min", first.value
                        );

                        Token max = expect(
                            TokenType.NUMBER
                        );

                        node.setAttribute(
                            "max", max.value
                        );

                    } else {

                        node.setAttribute(
                            "max", first.value
                        );
                    }

                    expect(TokenType.RPAREN);
                }

                if (check(TokenType.LBRACKET)) {

                    node.setAttribute(
                        "guard", parseGuard()
                    );
                }

                break;

            default:

                throw new IllegalArgumentException(
                    "Unsupported fragment: "
                    + keyword.value
                );
        }

        expect(TokenType.COLON);

        node.addChild(parseExpr());

        expect(TokenType.RPAREN);

        return node;
    }

    private String readAltSecondGuard() {

    int start = current;

    String guard = readCondition(
        TokenType.RBRACKET
    );

    int depth = 0;

    for (int i = start; i < current; i++) {

        Token token = tokens.get(i);

        if (token.type == TokenType.LPAREN
                || token.type == TokenType.LBRACKET) {

            depth++;

        } else if (token.type == TokenType.RPAREN
                || token.type == TokenType.RBRACKET) {

            depth--;

        } else if (token.type == TokenType.COMMA
                && depth == 0) {

            throw new IllegalArgumentException(
                "ALT requires exactly two guards"
                + " at position " + token.position
            );
        }
    }

    return guard;
    }
}