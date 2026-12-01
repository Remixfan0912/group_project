public class InteractionMetadata {

    public final String interactionId;
    public final String senderId;
    public final String receiverId;
    public final String label;
    public final MessageType type;

    public InteractionMetadata(
            String interactionId,
            String senderId,
            String receiverId,
            String label,
            MessageType type) {

        this.interactionId = interactionId;
        this.senderId = senderId;
        this.receiverId = receiverId;
        this.label = label;
        this.type = type;
    }

    public Message toMessage(String messageId) {
        return new Message(
            messageId,
            interactionId,
            senderId,
            receiverId,
            label,
            type
        );
    }
}