import java.util.ArrayList;
import java.util.List;

public class FragmentOperand {

    public final String id;
    public final String guard;
    public final List<String> elementIds;

    public FragmentOperand(String id, String guard) {
        this.id = id;
        this.guard = guard;
        this.elementIds = new ArrayList<>();
    }

    public void addElement(String elementId) {
        elementIds.add(elementId);
    }

    @Override
    public String toString() {
        return id + " | Guard: " + guard
                + " | Elements: " + elementIds;
    }
}