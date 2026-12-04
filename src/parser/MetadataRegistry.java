import java.util.Map;
import java.util.LinkedHashMap;

public class MetadataRegistry {

    private final Map<String, Lifeline> lifelines;
    private final Map<String, InteractionMetadata> interactions;

    public MetadataRegistry() {
        lifelines = new LinkedHashMap<>();
        interactions = new LinkedHashMap<>();
    }

    public void addLifeline(Lifeline lifeline) {

        if (lifeline == null
                || lifeline.id == null
                || lifeline.id.isBlank()) {
            throw new IllegalArgumentException(
                "Invalid lifeline"
            );
        }

        if (lifelines.containsKey(lifeline.id)) {
            throw new IllegalArgumentException(
                "Duplicate lifeline ID: " + lifeline.id
            );
        }

        lifelines.put(lifeline.id, lifeline);
    }

    public void addInteraction(
            InteractionMetadata metadata) {

        if (metadata == null
                || metadata.interactionId == null
                || metadata.interactionId.isBlank()
                || metadata.type == null) {
            throw new IllegalArgumentException(
                "Invalid interaction metadata"
            );
        }

        if (interactions.containsKey(
                metadata.interactionId)) {
            throw new IllegalArgumentException(
                "Duplicate interaction ID: "
                + metadata.interactionId
            );
        }

        if (metadata.type == MessageType.FOUND) {

            if (metadata.senderId != null) {
                throw new IllegalArgumentException(
                    "FOUND message must have null sender"
                );
            }

            validateLifeline(metadata.receiverId);

        } else if (metadata.type == MessageType.LOST) {

            validateLifeline(metadata.senderId);

            if (metadata.receiverId != null) {
                throw new IllegalArgumentException(
                    "LOST message must have null receiver"
                );
            }

        } else {

            validateLifeline(metadata.senderId);
            validateLifeline(metadata.receiverId);
        }

        interactions.put(
            metadata.interactionId, metadata
        );
    }

    private void validateLifeline(String id) {

        if (id == null || !lifelines.containsKey(id)) {
            throw new IllegalArgumentException(
                "Unknown lifeline ID: " + id
            );
        }
    }

    public Lifeline getLifeline(String id) {

        return lifelines.get(id);
    }

    public InteractionMetadata getInteraction(String id) {

        InteractionMetadata metadata =
            interactions.get(id);

        if (metadata == null) {
            throw new IllegalArgumentException(
                "Missing metadata for interaction: " + id
            );
        }

        return metadata;
    }

    public Message createMessage(
            String interactionId, String messageId) {

        return getInteraction(interactionId)
                .toMessage(messageId);
    }

    public void copyLifelinesTo(DiagramModel model) {

        for (Lifeline lifeline : lifelines.values()) {
            model.addLifeline(lifeline);
        }
    }
}