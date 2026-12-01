import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.LinkedHashMap;

public class CombinedFragment {

    public final String id;
    public final FragmentType type;
    public final List<FragmentOperand> operands;
    public final Map<String, String> attributes;

    public CombinedFragment(String id, FragmentType type) {
        this.id = id;
        this.type = type;
        this.operands = new ArrayList<>();
        this.attributes = new LinkedHashMap<>();
    }

    public void addOperand(FragmentOperand operand) {
        operands.add(operand);
    }

    public void setAttribute(String key, String value) {
        attributes.put(key, value);
    }

    public String getAttribute(String key) {
        return attributes.get(key);
    }

    @Override
    public String toString() {
        return id + " | " + type
                + " | Attributes: " + attributes
                + " | Operands: " + operands;
    }
}