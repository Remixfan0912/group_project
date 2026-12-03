import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.charset.StandardCharsets;

public class MessageIntegrationDemo {

    public static void main(String[] args) throws Exception {

        MetadataRegistry metadata = new MetadataRegistry();

        metadata.addLifeline(
            new Lifeline("L1", "user", "User")
        );

        metadata.addLifeline(
            new Lifeline("L2", "server", "Server")
        );

        metadata.addLifeline(
            new Lifeline("L3", "worker", "Worker")
        );

        metadata.addInteraction(
            new InteractionMetadata(
                "i1", "L1", "L2",
                "notify()",
                MessageType.ASYNCHRONOUS
            )
        );

        metadata.addInteraction(
            new InteractionMetadata(
                "i2", "L2", "L3",
                "create()",
                MessageType.CREATE
            )
        );

        metadata.addInteraction(
            new InteractionMetadata(
                "i3", null, "L1",
                "externalEvent()",
                MessageType.FOUND
            )
        );

        metadata.addInteraction(
            new InteractionMetadata(
                "i4", "L2", null,
                "sendEvent()",
                MessageType.LOST
            )
        );

        metadata.addInteraction(
            new InteractionMetadata(
                "i5", "L2", "L3",
                "destroy()",
                MessageType.DELETE
            )
        );

        String source = "i1.i2.i3.i4.i5.C";

        ASTNode root = new Parser(source).parse();

        DiagramModelBuilder builder =
            new DiagramModelBuilder(metadata);

        DiagramModel model = builder.build(
            "SD3", "Message Types Test", root
        );

        String json = JsonExporter.export(model);

        Files.writeString(
            Path.of("diagram-output.json"),
            json,
            StandardCharsets.UTF_8
        );

        System.out.println("Message integration demo exported.");
    }
}