public class Lifeline {

    public final String id;
    public final String name;
    public final String classifier;

    public Lifeline(String id,
                    String name,
                    String classifier) {

        this.id = id;
        this.name = name;
        this.classifier = classifier;
    }

    public String getDisplayName() {

        if (classifier == null || classifier.isEmpty()) {
            return name;
        }

        if (name == null || name.isEmpty()) {
            return ": " + classifier;
        }

        return name + " : " + classifier;
    }

    @Override
    public String toString() {

        return id + " | " + getDisplayName();
    }
}