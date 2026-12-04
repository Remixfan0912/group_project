import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.LinkedHashMap;

public class DiagramModel {

    public final String id;
    public final String name;

    public final Map<String, Lifeline> lifelines;
    public final Map<String, Message> messages;
    public final Map<String, CombinedFragment> fragments;
    public final List<String> rootElementIds;
    public final Map<String, InteractionReference> references;
    public ASTNode sourceAST;
    public final Map<String, Activation> activations;

    public DiagramModel(String id, String name) {
        this.id = id;
        this.name = name;

        this.lifelines = new LinkedHashMap<>();
        this.messages = new LinkedHashMap<>();
        this.fragments = new LinkedHashMap<>();
        this.rootElementIds = new ArrayList<>();
        this.references = new LinkedHashMap<>();
        this.activations = new LinkedHashMap<>();
    }

    public void addLifeline(Lifeline lifeline) {
        if (lifelines.containsKey(lifeline.id)) {
            throw new IllegalArgumentException(
                "Duplicate lifeline ID: " + lifeline.id
            );
        }

        lifelines.put(lifeline.id, lifeline);
    }

    public void addMessage(Message message) {
        checkElementId(message.id);
        messages.put(message.id, message);
    }

    public void addFragment(CombinedFragment fragment) {
        checkElementId(fragment.id);
        fragments.put(fragment.id, fragment);
    }

    private void checkElementId(String id) {

        if (id == null || id.isBlank()) {
            throw new IllegalArgumentException(
                "Element ID cannot be empty"
            );
        }

        if (messages.containsKey(id)
                || fragments.containsKey(id)
                || references.containsKey(id)) {
            throw new IllegalArgumentException(
                "Duplicate element ID: " + id
            );
        }
    }

    public void addRootElement(String elementId) {

        if (!messages.containsKey(elementId)
                && !fragments.containsKey(elementId)
                && !references.containsKey(elementId)) {
            throw new IllegalArgumentException(
                "Unknown element ID: " + elementId
            );
        }

        rootElementIds.add(elementId);
    }   

    public Lifeline getLifeline(String id) {
        return lifelines.get(id);
    }

    public Message getMessage(String id) {
        return messages.get(id);
    }

    public CombinedFragment getFragment(String id) {
        return fragments.get(id);
    }

    public void printModel() {
        System.out.println("Diagram: " + name);

        System.out.println("\nLifelines:");
        for (Lifeline lifeline : lifelines.values()) {
            System.out.println("  " + lifeline);
        }

        System.out.println("\nMessages:");
        for (Message message : messages.values()) {
            System.out.println("  " + message);
        }

        System.out.println("\nCombined Fragments:");
        for (CombinedFragment fragment : fragments.values()) {
            System.out.println("  " + fragment);
        }

        System.out.println("\nRoot Elements:");
        System.out.println("  " + rootElementIds);
    }

    public void addReference(InteractionReference reference) {
        checkElementId(reference.id);
        references.put(reference.id, reference);
    }

    public InteractionReference getReference(String id) {
        return references.get(id);
    }

    public void addActivation(Activation activation) {

        if (activation == null
                || activation.id == null
                || activation.id.isBlank()) {
            throw new IllegalArgumentException(
                "Invalid activation"
            );
        }

        if (activations.containsKey(activation.id)) {
            throw new IllegalArgumentException(
                "Duplicate activation ID: " + activation.id
            );
        }

        if (!lifelines.containsKey(activation.lifelineId)) {
            throw new IllegalArgumentException(
                "Unknown activation lifeline"
            );
        }

        if (!messages.containsKey(activation.startMessageId)
                || !messages.containsKey(activation.endMessageId)) {
            throw new IllegalArgumentException(
                "Unknown activation message"
            );
        }

        activations.put(activation.id, activation);
    }

    public Activation getActivation(String id) {
        return activations.get(id);
    }
}