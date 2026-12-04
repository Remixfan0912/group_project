import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.charset.StandardCharsets;

public class IntegrationDemo {

    public static void main(String[] args) throws Exception {

        MetadataRegistry metadata = new MetadataRegistry();

        metadata.addLifeline(
            new Lifeline("L1", "user", "User")
        );

        metadata.addLifeline(
            new Lifeline("L2", "server", "Server")
        );

        metadata.addInteraction(
            new InteractionMetadata(
                "i1", "L1", "L2",
                "login()",
                MessageType.SYNCHRONOUS
            )
        );

        metadata.addInteraction(
            new InteractionMetadata(
                "i2", "L2", "L1",
                "success",
                MessageType.REPLY
            )
        );

        String source =
            "(i1.i2.C) >> (ref Authentication)";

        ASTNode root = new Parser(source).parse();

        DiagramModelBuilder builder =
            new DiagramModelBuilder(metadata);

        DiagramModel model = builder.build(
            "SD2", "Activation and Reference Test", root
        );

        model.addActivation(
            new Activation("A1", "L2", "M1", "M2")
        );

        String json = JsonExporter.export(model);

        Files.writeString(
            Path.of("diagram-output.json"),
            json,
            StandardCharsets.UTF_8
        );

        System.out.println("Integration demo exported.");
    }
}