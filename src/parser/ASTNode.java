import java.util.ArrayList;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;

public class ASTNode {

    public final ASTNodeType type;
    public final String value;
    public final int position;

    public final List<ASTNode> children;
    public final Map<String, String> attributes;

    public ASTNode(ASTNodeType type,
                   String value,
                   int position) {

        this.type = type;
        this.value = value;
        this.position = position;

        this.children = new ArrayList<>();
        this.attributes = new LinkedHashMap<>();
    }

    public void addChild(ASTNode child) {
        children.add(child);
    }

    public void setAttribute(String key, String value) {
        attributes.put(key, value);
    }

    public String getAttribute(String key) {
        return attributes.get(key);
    }

    public void printTree(int depth) {

        String indent = "  ".repeat(depth);

        System.out.print(indent + type);

        if (value != null && !value.isEmpty()) {
            System.out.print(" (" + value + ")");
        }

        if (!attributes.isEmpty()) {
            System.out.print(" " + attributes);
        }

        System.out.println();

        for (ASTNode child : children) {
            child.printTree(depth + 1);
        }
    }
}