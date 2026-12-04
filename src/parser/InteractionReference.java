public class InteractionReference {

    public final String id;
    public final String name;

    public InteractionReference(String id, String name) {
        this.id = id;
        this.name = name;
    }

    @Override
    public String toString() {
        return id + " | ref | " + name;
    }
}