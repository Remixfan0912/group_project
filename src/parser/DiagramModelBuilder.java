import java.util.List;

public class DiagramModelBuilder {

    private final MetadataRegistry metadata;

    private DiagramModel model;

    private int messageCounter;
    private int fragmentCounter;
    private int operandCounter;
    private int referenceCounter;

    public DiagramModelBuilder(MetadataRegistry metadata) {
        this.metadata = metadata;
    }

    public DiagramModel build(
            String id, String name, ASTNode root) {

        if (root == null) {
            throw new IllegalArgumentException(
                "AST root cannot be null"
            );
        }

        model = new DiagramModel(id, name);
        model.sourceAST = root;

        messageCounter = 0;
        fragmentCounter = 0;
        operandCounter = 0;
        referenceCounter = 0;

        metadata.copyLifelinesTo(model);

        visit(root, model.rootElementIds);

        ModelValidator.validate(model);
        
        return model;
    }

    private void visit(
            ASTNode node, List<String> target) {

        switch (node.type) {

            case INTERACTION:
                addMessage(node, target);
                break;

            case TERMINAL:
                break;

        case STRICT:
            if ("strict".equals(node.value)) {
                addFragment(node, target);
            } else {
                for (ASTNode child : node.children) {
                    visit(child, target);
                }
            }
            break;

        case SEQ:
            addFragment(node, target);
            break;

        case CHAIN:
        case GROUP:
            for (ASTNode child : node.children) {
                visit(child, target);
            }
            break;

            case ALT:
            case PAR:
            case LOOP:
            case OPT:
            case BREAK:
            case NEG:
            case CRITICAL:
            case ASSERT:
            case IGNORE:
            case CONSIDER:

                addFragment(node, target);
                break;

            case REF:
                addReference(node, target);
                break;

            default:
                throw new IllegalArgumentException(
                    "Unsupported AST node: " + node.type
                );
        }
    }

    private void addMessage(
            ASTNode node, List<String> target) {

        String id = "M" + (++messageCounter);

        Message message =
            metadata.createMessage(node.value, id);

        model.addMessage(message);
        target.add(id);
    }

    private void addReference(
            ASTNode node, List<String> target) {

        String id = "R" + (++referenceCounter);

        InteractionReference reference =
            new InteractionReference(id, node.value);

        model.addReference(reference);
        target.add(id);
    }

    private void addFragment(
            ASTNode node, List<String> target) {

        String id = "F" + (++fragmentCounter);

        FragmentType type =
            FragmentType.valueOf(node.type.name());

        CombinedFragment fragment =
            new CombinedFragment(id, type);

        fragment.attributes.putAll(node.attributes);

        model.addFragment(fragment);
        target.add(id);

    if (node.type == ASTNodeType.ALT
            || node.type == ASTNodeType.PAR
            || node.type == ASTNodeType.STRICT
            || node.type == ASTNodeType.SEQ) {

            for (int i = 0;
                    i < node.children.size(); i++) {

                String guard = null;

                if (node.type == ASTNodeType.ALT) {
                    guard = node.getAttribute(
                        "guard" + (i + 1)
                    );
                }

                FragmentOperand operand =
                    new FragmentOperand(
                        "O" + (++operandCounter),
                        guard
                    );

                fragment.addOperand(operand);

                visit(
                    node.children.get(i),
                    operand.elementIds
                );
            }

        } else {

            FragmentOperand operand =
                new FragmentOperand(
                    "O" + (++operandCounter),
                    node.getAttribute("guard")
                );

            fragment.addOperand(operand);

            for (ASTNode child : node.children) {
                visit(child, operand.elementIds);
            }
        }
    }
}