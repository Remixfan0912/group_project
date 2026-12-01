public class ActivationTest {

    public static void main(String[] args) {

        DiagramModel model =
            new DiagramModel("SD1", "Activation Test");

        model.addLifeline(
            new Lifeline("L1", "user", "User")
        );

        model.addLifeline(
            new Lifeline("L2", "server", "Server")
        );

        model.addMessage(
            new Message(
                "M1", "i1", "L1", "L2",
                "login()", MessageType.SYNCHRONOUS
            )
        );

        model.addMessage(
            new Message(
                "M2", "i2", "L2", "L1",
                "success", MessageType.REPLY
            )
        );

        Activation activation =
            new Activation("A1", "L2", "M1", "M2");

        model.addActivation(activation);

        if (model.activations.size() != 1) {
            throw new AssertionError("Activation count failed");
        }

        if (model.getActivation("A1") != activation) {
            throw new AssertionError("Activation lookup failed");
        }

        String json = JsonExporter.export(model);

        if (!json.contains("\"activations\":[{")) {
            throw new AssertionError("Activation export failed");
        }

        if (!json.contains("\"startMessageId\":\"M1\"")) {
            throw new AssertionError("Start message failed");
        }

        if (!json.contains("\"endMessageId\":\"M2\"")) {
            throw new AssertionError("End message failed");
        }

        System.out.println("Passed: 5/5");
    }
}