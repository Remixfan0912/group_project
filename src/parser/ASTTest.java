public class ASTTest {

    public static void main(String[] args) {

        // Create a loop node
        ASTNode loop = new ASTNode(
            ASTNodeType.LOOP, "loop", 1
        );

        loop.setAttribute("min", "1");
        loop.setAttribute("max", "5");
        loop.setAttribute("guard", "x > 0");

        // Create a strict sequence
        ASTNode strict = new ASTNode(
            ASTNodeType.STRICT, ".", 19
        );

        // Create interaction and terminal nodes
        ASTNode interaction = new ASTNode(
            ASTNodeType.INTERACTION, "i1", 17
        );

        ASTNode terminal = new ASTNode(
            ASTNodeType.TERMINAL, "C", 20
        );

        // Build the tree
        strict.addChild(interaction);
        strict.addChild(terminal);

        loop.addChild(strict);

        // Print the AST
        System.out.println("AST Structure:");
        loop.printTree(0);
    }
}