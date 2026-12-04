public class ModelValidatorTest {

    private static int passed = 0;
    private static int total = 0;

    private static void test(
            String name,
            Runnable action,
            boolean expectError) {

        total++;
        boolean rejected = false;

        try {
            action.run();
        } catch (IllegalArgumentException e) {
            rejected = true;
        }

        if (rejected == expectError) {
            passed++;
            System.out.println("PASS: " + name);
        } else {
            System.out.println("FAIL: " + name);
        }
    }

    private static DiagramModel createModel() {

        DiagramModel model =
            new DiagramModel("SD1", "Validation Test");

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

        model.addRootElement("M1");

        return model;
    }

    public static void main(String[] args) {

        test("Valid model", () -> {

            ModelValidator.validate(createModel());

        }, false);

        test("Unknown sender", () -> {

            DiagramModel model = createModel();

            model.addMessage(
                new Message(
                    "M2", "i2", "UNKNOWN", "L2",
                    "test()", MessageType.SYNCHRONOUS
                )
            );

            model.addRootElement("M2");

            ModelValidator.validate(model);

        }, true);

        test("Unknown root element", () -> {

            DiagramModel model = createModel();

            model.rootElementIds.add("UNKNOWN");

            ModelValidator.validate(model);

        }, true);

        test("Repeated element", () -> {

            DiagramModel model = createModel();

            model.rootElementIds.add("M1");

            ModelValidator.validate(model);

        }, true);

        test("Unreachable message", () -> {

            DiagramModel model = createModel();

            model.rootElementIds.clear();

            ModelValidator.validate(model);

        }, true);

        test("Invalid fragment operands", () -> {

            DiagramModel model = createModel();

            CombinedFragment fragment =
                new CombinedFragment(
                    "F1", FragmentType.ALT
                );

            fragment.addOperand(
                new FragmentOperand("O1", "valid")
            );

            model.addFragment(fragment);
            model.addRootElement("F1");

            ModelValidator.validate(model);

        }, true);

        test("Circular fragment", () -> {

            DiagramModel model = createModel();

            CombinedFragment fragment =
                new CombinedFragment(
                    "F1", FragmentType.LOOP
                );

            FragmentOperand operand =
                new FragmentOperand("O1", "x > 0");

            operand.addElement("F1");

            fragment.addOperand(operand);

            model.addFragment(fragment);
            model.addRootElement("F1");

            ModelValidator.validate(model);

        }, true);

        test("Valid nested fragment", () -> {

            DiagramModel model = createModel();

            model.rootElementIds.clear();

            CombinedFragment fragment =
                new CombinedFragment(
                    "F1", FragmentType.LOOP
                );

            FragmentOperand operand =
                new FragmentOperand("O1", "x > 0");

            operand.addElement("M1");

            fragment.addOperand(operand);

            model.addFragment(fragment);
            model.addRootElement("F1");

            ModelValidator.validate(model);

        }, false);

        test("Valid activation", () -> {

            DiagramModel model = createModel();

            model.addActivation(
                new Activation("A1", "L2", "M1", "M1")
            );

            ModelValidator.validate(model);

        }, false);

        test("Valid reference", () -> {

            DiagramModel model = createModel();

            model.addReference(
                new InteractionReference("R1", "Login")
            );

            model.addRootElement("R1");

            ModelValidator.validate(model);

        }, false);

        System.out.println(
            "\nPassed: " + passed + "/" + total
        );

        if (passed != total) {
            throw new AssertionError(
                "Validation tests failed"
            );
        }
    }
}