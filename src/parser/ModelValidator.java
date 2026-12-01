import java.util.HashSet;
import java.util.Set;

public class ModelValidator {

    public static void validate(DiagramModel model) {

        Set<String> visited = new HashSet<>();
        Set<String> active = new HashSet<>();
        Set<String> operandIds = new HashSet<>();

        for (Message message : model.messages.values()) {

            if (message.type == null) {
                fail("Missing message type: " + message.id);
            }

            if (message.type == MessageType.FOUND) {

                if (message.senderId != null) {
                    fail("Invalid FOUND sender: " + message.id);
                }

            } else {
                validateLifeline(model, message.senderId);
            }

            if (message.type == MessageType.LOST) {

                if (message.receiverId != null) {
                    fail("Invalid LOST receiver: " + message.id);
                }

            } else {
                validateLifeline(model, message.receiverId);
            }
        }

        for (String id : model.rootElementIds) {
            validateElement(
                model, id, visited, active, operandIds
            );
        }

        int expected = model.messages.size()
                     + model.fragments.size()
                     + model.references.size();

        if (visited.size() != expected) {
            fail("Unreachable diagram elements");
        }

        for (Activation activation :
                model.activations.values()) {

            validateLifeline(model, activation.lifelineId);

            if (!model.messages.containsKey(
                    activation.startMessageId)
                    || !model.messages.containsKey(
                    activation.endMessageId)) {

                fail("Invalid activation: " + activation.id);
            }
        }
    }

    private static void validateElement(
            DiagramModel model,
            String id,
            Set<String> visited,
            Set<String> active,
            Set<String> operandIds) {

        if (active.contains(id)) {
            fail("Circular fragment reference: " + id);
        }

        if (!visited.add(id)) {
            fail("Repeated element reference: " + id);
        }

        if (model.messages.containsKey(id)
                || model.references.containsKey(id)) {
            return;
        }

        CombinedFragment fragment =
            model.getFragment(id);

        if (fragment == null) {
            fail("Unknown element: " + id);
        }

        if (fragment.type == null) {
            fail("Missing fragment type: " + id);
        }

        active.add(id);

        int count = fragment.operands.size();

        switch (fragment.type) {

            case ALT:
            case PAR:
                if (count < 2) {
                    fail("Insufficient operands: " + id);
                }
                break;

            case STRICT:
            case SEQ:
                if (count < 1) {
                    fail("Missing operands: " + id);
                }
                break;

            default:
                if (count != 1) {
                    fail("Invalid operand count: " + id);
                }
        }

        for (FragmentOperand operand :
                fragment.operands) {

            if (operand.id == null
                    || operand.id.isBlank()
                    || !operandIds.add(operand.id)) {

                fail("Invalid operand ID: " + operand.id);
            }

            for (String childId : operand.elementIds) {

                validateElement(
                    model,
                    childId,
                    visited,
                    active,
                    operandIds
                );
            }
        }

        active.remove(id);
    }

    private static void validateLifeline(
            DiagramModel model, String id) {

        if (id == null
                || !model.lifelines.containsKey(id)) {

            fail("Unknown lifeline: " + id);
        }
    }

    private static void fail(String message) {
        throw new IllegalArgumentException(message);
    }
}