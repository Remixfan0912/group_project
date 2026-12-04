import java.util.Map;
import java.util.Collection;
import java.util.LinkedHashMap;

public class JsonExporter {

    public static String export(DiagramModel model) {

        Map<String, Object> data = new LinkedHashMap<>();

        data.put("id", model.id);
        data.put("name", model.name);
        data.put("lifelines", model.lifelines.values());
        data.put("messages", model.messages.values());
        data.put("fragments", model.fragments.values());
        data.put("references", model.references.values());
        data.put("rootElementIds", model.rootElementIds);
        data.put("sourceAST", model.sourceAST);
        data.put("activations", model.activations.values());

        return toJson(data);
    }

    private static String toJson(Object value) {

        if (value == null) {
            return "null";
        }

        if (value instanceof String
                || value instanceof Enum<?>) {
            return quote(value.toString());
        }

        if (value instanceof Number
                || value instanceof Boolean) {
            return value.toString();
        }

        if (value instanceof Map<?, ?>) {

            Map<?, ?> map = (Map<?, ?>) value;

            StringBuilder result = new StringBuilder("{");
            boolean first = true;

            for (Map.Entry<?, ?> entry : map.entrySet()) {

                if (!first) {
                    result.append(",");
                }

                result.append(quote(entry.getKey().toString()));
                result.append(":");
                result.append(toJson(entry.getValue()));

                first = false;
            }

            return result.append("}").toString();
        }

        if (value instanceof Collection<?>) {

            Collection<?> collection = (Collection<?>) value;

            StringBuilder result = new StringBuilder("[");
            boolean first = true;

            for (Object item : collection) {

                if (!first) {
                    result.append(",");
                }

                result.append(toJson(item));
                first = false;
            }

            return result.append("]").toString();
        }

        Map<String, Object> data = new LinkedHashMap<>();

        if (value instanceof Lifeline) {

            Lifeline item = (Lifeline) value;

            data.put("id", item.id);
            data.put("name", item.name);
            data.put("classifier", item.classifier);
            data.put("displayName", item.getDisplayName());

        } else if (value instanceof Message) {

            Message item = (Message) value;

            data.put("id", item.id);
            data.put("interactionId", item.interactionId);
            data.put("senderId", item.senderId);
            data.put("receiverId", item.receiverId);
            data.put("label", item.label);
            data.put("type", item.type);
            data.put("selfMessage", item.isSelfMessage());

        } else if (value instanceof CombinedFragment) {

            CombinedFragment item =
                (CombinedFragment) value;

            data.put("id", item.id);
            data.put("type", item.type);
            data.put("label", item.type.getUmlLabel());
            data.put("attributes", item.attributes);
            data.put("operands", item.operands);

        } else if (value instanceof FragmentOperand) {

            FragmentOperand item =
                (FragmentOperand) value;

            data.put("id", item.id);
            data.put("guard", item.guard);
            data.put("elementIds", item.elementIds);

        } else if (value instanceof InteractionReference) {

            InteractionReference item =
                (InteractionReference) value;

            data.put("id", item.id);
            data.put("name", item.name);

        } else if (value instanceof Activation) {

            Activation item = (Activation) value;

            data.put("id", item.id);
            data.put("lifelineId", item.lifelineId);
            data.put("startMessageId", item.startMessageId);
            data.put("endMessageId", item.endMessageId);
            
        } else if (value instanceof ASTNode) {

            ASTNode item = (ASTNode) value;

            data.put("type", item.type);
            data.put("value", item.value);
            data.put("position", item.position);
            data.put("attributes", item.attributes);
            data.put("children", item.children);

        } else {

            throw new IllegalArgumentException(
                "Unsupported JSON value: "
                + value.getClass().getName()
            );
        }

        return toJson(data);
    }

    private static String quote(String text) {

        StringBuilder result = new StringBuilder("\"");

        for (int i = 0; i < text.length(); i++) {

            char ch = text.charAt(i);

            switch (ch) {

                case '"':
                    result.append("\\\"");
                    break;

                case '\\':
                    result.append("\\\\");
                    break;

                case '\n':
                    result.append("\\n");
                    break;

                case '\r':
                    result.append("\\r");
                    break;

                case '\t':
                    result.append("\\t");
                    break;

                case '\b':
                    result.append("\\b");
                    break;

                case '\f':
                    result.append("\\f");
                    break;

                default:

                    if (ch < 32) {
                        result.append(
                            String.format("\\u%04x", (int) ch)
                        );
                    } else {
                        result.append(ch);
                    }
            }
        }

        return result.append("\"").toString();
    }
}