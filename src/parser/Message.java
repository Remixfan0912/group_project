public class Message {

    public final String id;
    public final String interactionId;
    public final String senderId;
    public final String receiverId;
    public final String label;
    public final MessageType type;

    public Message(String id,
                   String interactionId,
                   String senderId,
                   String receiverId,
                   String label,
                   MessageType type) {

        this.id = id;
        this.interactionId = interactionId;
        this.senderId = senderId;
        this.receiverId = receiverId;
        this.label = label;
        this.type = type;
    }

    public boolean isSelfMessage() {

        return senderId != null
                && senderId.equals(receiverId);
    }

    @Override
    public String toString() {

        return id + " | "
                + interactionId + " | "
                + senderId + " -> "
                + receiverId + " | "
                + label + " | "
                + type;
    }
}