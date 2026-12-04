public enum FragmentType {

    ALT,
    PAR,
    LOOP,
    OPT,
    BREAK,
    NEG,
    CRITICAL,
    ASSERT,
    IGNORE,
    CONSIDER,
    STRICT,
    SEQ;

    public String getUmlLabel() {

        return name().toLowerCase(
            java.util.Locale.ROOT
        );
    }
}