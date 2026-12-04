public class Activation {

    public final String id;
    public final String lifelineId;
    public final String startMessageId;
    public final String endMessageId;

    public Activation(
            String id,
            String lifelineId,
            String startMessageId,
            String endMessageId) {

        this.id = id;
        this.lifelineId = lifelineId;
        this.startMessageId = startMessageId;
        this.endMessageId = endMessageId;
    }
}