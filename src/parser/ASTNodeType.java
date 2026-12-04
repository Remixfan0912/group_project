public enum ASTNodeType {

    // Basic behavior
    INTERACTION,
    TERMINAL,

    // Sequencing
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

    // Modularity
    REF,

    // Grouping
    GROUP
}