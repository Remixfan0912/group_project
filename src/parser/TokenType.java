public enum TokenType {

    // Basic values
    IDENTIFIER,
    NUMBER,
    STRING,

    // Sequencing operators
    DOT,
    STRICT,
    SEQ,
    CHAIN,

    // Choice and concurrency
    ALT,
    PAR,

    // Combined fragments
    LOOP,
    OPT,
    BREAK,
    NEG,
    CRITICAL,
    ASSERT,
    IGNORE,
    CONSIDER,

    // Interaction reference
    REF,

    // Delimiters
    LPAREN,
    RPAREN,
    LBRACKET,
    RBRACKET,
    LANGLE,
    RANGLE,
    COMMA,
    COLON,

    // Condition operators
    OPERATOR,

    // Completion and continuation
    TERMINAL,

    // End of input
    EOF
}