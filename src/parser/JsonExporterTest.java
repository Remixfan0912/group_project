import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.charset.StandardCharsets;

public class JsonExporterTest {

    private static int passed = 0;
    private static int total = 0;

    private static void check(String name, boolean result) {

        total++;

        if (result) {
            passed++;
            System.out.println("PASS: " + name);
        } else {
            System.out.println("FAIL: " + name);
        }
    }

    public static void main(String[] args) throws Exception {

        MetadataRegistry metadata =
            new MetadataRegistry();

        metadata.addLifeline(
            new Lifeline("L1", "user", "User")
        );

        metadata.addLifeline(
            new Lifeline("L2", "server", "Server")
        );

        metadata.addInteraction(
            new InteractionMetadata(
                "i1", "L1", "L2",
                "login(\"admin\")",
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

        metadata.addInteraction(
            new InteractionMetadata(
                "i3", "L2", "L2",
                "validate()",
                MessageType.SYNCHRONOUS
            )
        );

        metadata.addInteraction(
            new InteractionMetadata(
                "i4", null, "L1",
                "external()",
                MessageType.FOUND
            )
        );

        String source =
            "i1.(loop(1,5)[x > 0]: "
            + "(i3.C) alt [valid, invalid] (i2.C))";

        ASTNode root = new Parser(source).parse();

        DiagramModelBuilder builder =
            new DiagramModelBuilder(metadata);

        DiagramModel model =
            builder.build("SD1", "Login Sequence", root);

        String json = JsonExporter.export(model);

        check("JSON object",
            json.startsWith("{") && json.endsWith("}"));

        check("Diagram ID",
            json.contains("\"id\":\"SD1\""));

        check("Diagram name",
            json.contains("\"name\":\"Login Sequence\""));

        check("Lifelines",
            json.contains("\"lifelines\":["));

        check("Display name",
            json.contains("\"displayName\":\"user : User\""));

        check("Messages",
            json.contains("\"messages\":["));

        check("Message type",
            json.contains("\"type\":\"SYNCHRONOUS\""));

        check("Reply type",
            json.contains("\"type\":\"REPLY\""));

        check("Sender",
            json.contains("\"senderId\":\"L1\""));

        check("Receiver",
            json.contains("\"receiverId\":\"L2\""));

        check("Escaped quotation marks",
            json.contains("login(\\\"admin\\\")"));

        check("Self message",
            json.contains("\"selfMessage\":true"));

        check("Fragments",
            json.contains("\"fragments\":["));

        check("Loop fragment",
            json.contains("\"type\":\"LOOP\""));

        check("ALT fragment",
            json.contains("\"type\":\"ALT\""));

        check("Loop minimum",
            json.contains("\"min\":\"1\""));

        check("Loop maximum",
            json.contains("\"max\":\"5\""));

        check("Loop guard",
            json.contains("\"guard\":\"x > 0\""));

        check("ALT guard",
            json.contains("\"guard\":\"valid\""));

        check("Operands",
            json.contains("\"operands\":["));

        check("Nested fragment",
            json.contains("\"elementIds\":[\"F2\"]"));

        check("Root elements",
            json.contains(
                "\"rootElementIds\":[\"M1\",\"F1\"]"
            ));

        check("Original AST",
            json.contains("\"sourceAST\":{"));

        DiagramModel foundModel = builder.build(
            "SD2", "Found Test",
            new Parser("i4.C").parse()
        );

        String foundJson =
            JsonExporter.export(foundModel);

        check("Null sender",
            foundJson.contains("\"senderId\":null"));

        DiagramModel refModel = builder.build(
            "SD3", "Reference Test",
            new Parser("ref Login").parse()
        );

        String refJson =
            JsonExporter.export(refModel);

        check("Interaction reference",
            refJson.contains(
                "\"references\":[{\"id\":\"R1\","
                + "\"name\":\"Login\"}]"
            ));

                // STRICT fragment export test
        DiagramModel strictModel = builder.build(
            "SD4", "Strict Test",
            new Parser("i1 strict i2.C").parse()
        );

        String strictJson = JsonExporter.export(strictModel);

        check("STRICT fragment export",
            strictJson.contains("\"type\":\"STRICT\""));

        check("STRICT root element",
            strictJson.contains("\"rootElementIds\":[\"F1\"]"));

        check("STRICT first operand",
            strictJson.contains("\"elementIds\":[\"M1\"]"));

        check("STRICT second operand",
            strictJson.contains("\"elementIds\":[\"M2\"]"));


        // SEQ fragment export test
        DiagramModel seqModel = builder.build(
            "SD5", "Sequence Test",
            new Parser("i1 seq i2.C").parse()
        );

        String seqJson = JsonExporter.export(seqModel);

        check("SEQ fragment export",
            seqJson.contains("\"type\":\"SEQ\""));

        check("SEQ root element",
            seqJson.contains("\"rootElementIds\":[\"F1\"]"));

        check("SEQ first operand",
            seqJson.contains("\"elementIds\":[\"M1\"]"));

        check("SEQ second operand",
            seqJson.contains("\"elementIds\":[\"M2\"]"));


        // Export additional integration test files
        Files.writeString(
            Path.of("strict-output.json"),
            strictJson,
            StandardCharsets.UTF_8
        );

        Files.writeString(
            Path.of("seq-output.json"),
            seqJson,
            StandardCharsets.UTF_8
        );
        Path output = Path.of("diagram-output.json");

        Files.writeString(
            output, json, StandardCharsets.UTF_8
        );

        check("JSON file created",
            Files.exists(output));

        check("JSON file content",
            Files.readString(
                output, StandardCharsets.UTF_8
            ).equals(json));

        System.out.println(
            "\nJSON exported to: "
            + output.toAbsolutePath()
        );

        System.out.println(
            "\nPassed: " + passed + "/" + total
        );

        if (passed != total) {
            throw new AssertionError(
                "JSON exporter tests failed"
            );
        }
    }
}