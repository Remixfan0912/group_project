/**
 * Six demonstration cases showcasing every UML 2.5.1 sequence diagram
 * requirement from the assignment:
 *  1. All 8 UML message arrow styles (sync, async, reply, self, create, destroy, found, lost)
 *  2. Nested activations & external lifeline ordering/coordinates
 *  3. Login & Retry Flow (alt [c1, c2], loop(1, 3)[retry], opt, ref, raise)
 *  4. Deeply nested E-Commerce Checkout (strict/seq, par, critical, break, assert, neg, ignore, consider)
 *  5. Dynamic Participant Creation, Destruction & Explicit Notes
 *  6. Right-to-Left & Long Parameterized Messages
 */

export const DEMOS = [
  {
    id: "all-8-arrows",
    name: "1. All 8 UML Message Arrow Styles",
    description: "Demonstrates synchronous, asynchronous, reply, self-message, create, destroy, found, and lost arrows with strict black-and-white UML 2.5.1 notation.",
    spec: {
      title: "UML 2.5.1 Message Notation Catalog",
      expression: "m_found >> m_sync >> m_async >> m_self >> m_create >> m_reply >> m_destroy >> m_lost",
      lifeline_roles: {
        Client: "actor",
        Controller: "control",
        Worker: "participant",
        AuditBus: "boundary"
      },
      git: {
        m_found: { guard: "", caller: "", nature: "call", callee: "Client", message_type: "found", operation: "externalTrigger", inputs: ["req"], outputs: [], actions: "" },
        m_sync: { guard: "", caller: "Client", nature: "call", callee: "Controller", message_type: "synchronous", operation: "submitJob", inputs: ["jobId"], outputs: [], actions: "" },
        m_async: { guard: "", caller: "Controller", nature: "call", callee: "AuditBus", message_type: "asynchronous", operation: "emitEvent", inputs: ["STARTED"], outputs: [], actions: "" },
        m_self: { guard: "", caller: "Controller", nature: "call", callee: "Controller", message_type: "self", operation: "validatePayload", inputs: [], outputs: [], actions: "" },
        m_create: { guard: "", caller: "Controller", nature: "call", callee: "Worker", message_type: "create", operation: "createWorker", inputs: ["cfg"], outputs: [], actions: "" },
        m_reply: { guard: "", caller: "Controller", nature: "return", callee: "Client", message_type: "reply", operation: "accepted", inputs: [], outputs: ["202"], actions: "" },
        m_destroy: { guard: "", caller: "Controller", nature: "call", callee: "Worker", message_type: "destroy", operation: "shutdown", inputs: [], outputs: [], actions: "" },
        m_lost: { guard: "", caller: "AuditBus", nature: "call", callee: "", message_type: "lost", operation: "droppedPacket", inputs: [], outputs: [], actions: "" }
      },
      external_layout: {
        lifeline_order: ["Client", "Controller", "Worker", "AuditBus"],
        show_diagram_frame: true,
        activations: [
          { lifeline: "Controller", start: "m_sync", end: "m_destroy", level: 0 },
          { lifeline: "Controller", start: "m_self", end: "m_self", level: 1 }
        ]
      }
    }
  },
  {
    id: "external-layout-activations",
    name: "2. External Lifeline Order & Nested Activations",
    description: "Proves layout-drawing separation: receives an explicit external lifeline order (Client, Database, AuthService) and explicit nested activation intervals without inventing activations.",
    spec: {
      title: "External Layout & Nested Execution Specifications",
      expression: "i1 >> i2 >> i3 >> i4 >> i5 >> i6",
      lifeline_roles: {
        Client: "actor",
        Database: "database",
        AuthService: "control"
      },
      git: {
        i1: { guard: "", caller: "Client", nature: "call", callee: "AuthService", message_type: "synchronous", operation: "authenticate", inputs: ["token"], outputs: [], actions: "" },
        i2: { guard: "", caller: "AuthService", nature: "call", callee: "AuthService", message_type: "self", operation: "decodeJwt", inputs: ["token"], outputs: [], actions: "" },
        i3: { guard: "", caller: "AuthService", nature: "call", callee: "Database", message_type: "synchronous", operation: "findSession", inputs: ["sid"], outputs: [], actions: "" },
        i4: { guard: "", caller: "Database", nature: "return", callee: "AuthService", message_type: "reply", operation: "", inputs: [], outputs: ["sessionRecord"], actions: "" },
        i5: { guard: "valid", caller: "AuthService", nature: "call", callee: "AuthService", message_type: "self", operation: "refreshExpiry", inputs: [], outputs: [], actions: "" },
        i6: { guard: "", caller: "AuthService", nature: "return", callee: "Client", message_type: "reply", operation: "", inputs: [], outputs: ["sessionOk"], actions: "" }
      },
      external_layout: {
        lifeline_order: ["Client", "Database", "AuthService"],
        lifeline_x: { Client: 140, Database: 380, AuthService: 620 },
        show_diagram_frame: true,
        activations: [
          { lifeline: "AuthService", start: "i1", end: "i6", level: 0 },
          { lifeline: "AuthService", start: "i2", end: "i2", level: 1 },
          { lifeline: "Database", start: "i3", end: "i4", level: 0 },
          { lifeline: "AuthService", start: "i5", end: "i5", level: 1 }
        ],
        notes: [
          { target: "Database", after: "i4", text: "Lifeline order (Client, Database, AuthService) and X positions were supplied externally." }
        ]
      }
    }
  },
  {
    id: "login-retry",
    name: "3. Login & Retry Flow (alt [c1, c2], loop, opt, ref)",
    description: "Uses the revised Process Algebra grammar directly including 'alt [ok, not ok]', 'loop(1, 3)[retry]', 'opt[valid]', 'ref SessionStart', and 'raise[AuthFailed]'.",
    spec: {
      title: "Login and Retry Flow",
      expression: "i1 >> (loop(1, 3)[retry]: (i2 >> (opt[valid]: i3))) >> (ref SessionStart alt [ok, not ok] raise[AuthFailed])",
      lifeline_roles: {
        Client: "actor",
        AuthService: "participant",
        UserDB: "database"
      },
      git: {
        i1: { guard: "", caller: "Client", nature: "call", callee: "AuthService", message_type: "synchronous", operation: "login", inputs: ["user", "pwd"], outputs: [], actions: "" },
        i2: { guard: "", caller: "AuthService", nature: "combined", callee: "UserDB", message_type: "synchronous", operation: "verify", inputs: ["user"], outputs: ["ok"], actions: "" },
        i3: { guard: "ok", caller: "AuthService", nature: "return", callee: "Client", message_type: "reply", operation: "issueToken", inputs: [], outputs: ["token"], actions: "logSuccess()" }
      },
      external_layout: {
        show_diagram_frame: true,
        activations: [
          { lifeline: "AuthService", start: "i1", end: "i3", level: 0 }
        ]
      }
    }
  },
  {
    id: "nested-checkout",
    name: "4. Deeply Nested Checkout (All Combined Fragments)",
    description: "Exercises strict vs seq weak sequencing, par, critical, break, assert, neg, ignore, consider, and termination markers (0, ◉).",
    spec: {
      title: "Nested E-Commerce Checkout",
      expression: "(strict: i1 >> (assert[total > 0]: ((i2 par i3) >> (break[out_of_stock]: (i4 >> 0)) >> (critical: (consider[i5, i6]: (i5 >> (neg: i5) >> i6)))))) >> (seq: (ignore[i7]: (i7 seq i8))) >> ◉",
      lifeline_roles: {
        Shopper: "actor",
        CheckoutAPI: "boundary",
        Inventory: "control",
        PaymentGW: "entity",
        LedgerDB: "database",
        Notifier: "participant"
      },
      git: {
        i1: ["", "Shopper", "call", "CheckoutAPI", "submitOrder", ["cartId", "total"], [], ""],
        i2: ["", "CheckoutAPI", "combined", "Inventory", "reserveStock", ["cartId"], ["reserved"], ""],
        i3: ["", "CheckoutAPI", "combined", "PaymentGW", "preAuth", ["total"], ["authCode"], ""],
        i4: ["!reserved", "CheckoutAPI", "return", "Shopper", "rejectOrder", [], ["OUT_OF_STOCK"], "releaseHold()"],
        i5: ["", "CheckoutAPI", "call", "LedgerDB", "debitAccount", ["authCode", "total"], [], "lockRow()"],
        i6: ["committed", "LedgerDB", "return", "CheckoutAPI", "confirmDebit", [], ["receiptId"], "unlockRow()"],
        i7: ["", "CheckoutAPI", "combined", "Notifier", "sendHeartbeat", [], ["pong"], ""],
        i8: ["", "CheckoutAPI", "return", "Shopper", "orderConfirmed", [], ["receiptId"], ""]
      },
      external_layout: {
        show_diagram_frame: true,
        activations: [
          { lifeline: "CheckoutAPI", start: "i1", end: "i8", level: 0 },
          { lifeline: "LedgerDB", start: "i5", end: "i6", level: 0 }
        ]
      }
    }
  },
  {
    id: "lifecycle-gates",
    name: "5. Dynamic Creation, Destruction & Ref",
    description: "Shows dynamic participant creation (header lowered to creation arrow Y), async tasks, ref frame, explicit activations, and lifeline termination cross.",
    spec: {
      title: "Worker Pool Lifecycle",
      expression: "c1 >> (loop(3)[tasksRemaining]: (c2 >> c3)) >> ref FlushMetrics >> c4",
      lifeline_roles: {
        Scheduler: "control",
        Worker: "participant",
        Queue: "entity"
      },
      git: {
        c1: { guard: "", caller: "Scheduler", nature: "call", callee: "Worker", message_type: "create", operation: "spawn", inputs: ["poolId"], outputs: [], actions: "" },
        c2: { guard: "", caller: "Scheduler", nature: "call", callee: "Worker", message_type: "asynchronous", operation: "dispatch", inputs: ["task"], outputs: [], actions: "" },
        c3: { guard: "", caller: "Worker", nature: "call", callee: "Queue", message_type: "synchronous", operation: "ack", inputs: ["taskId"], outputs: [], actions: "" },
        c4: { guard: "", caller: "Scheduler", nature: "call", callee: "Worker", message_type: "destroy", operation: "terminate", inputs: [], outputs: [], actions: "" }
      },
      external_layout: {
        lifeline_order: ["Scheduler", "Worker", "Queue"],
        show_diagram_frame: true,
        activations: [
          { lifeline: "Worker", start: "c2", end: "c3", level: 0 }
        ]
      }
    }
  },
  {
    id: "complex-labels",
    name: "6. Bidirectional Arrows & Long Labels",
    description: "Verifies white text-halo legibility over crossed lifelines, multi-line label wrapping, and clean right-to-left calls without arbitrary activations.",
    spec: {
      title: "Cross-Service Settlement Flow",
      expression: "s1 >> s2 >> (opt[risk_score < 80]: (s3 >> s4)) >> s5",
      lifeline_roles: {
        WebClient: "actor",
        APIGateway: "boundary",
        OrderService: "control",
        RiskEngine: "entity"
      },
      git: {
        s1: { guard: "session_valid", caller: "WebClient", nature: "call", callee: "APIGateway", message_type: "synchronous", operation: "create_settlement_order", inputs: ["merchant_id", "currency", "amount_cents"], outputs: [], actions: "" },
        s2: { guard: "", caller: "APIGateway", nature: "call", callee: "OrderService", message_type: "synchronous", operation: "validate_payload", inputs: ["OrderDTO"], outputs: [], actions: "" },
        s3: { guard: "", caller: "OrderService", nature: "call", callee: "RiskEngine", message_type: "synchronous", operation: "evaluate_fraud_rules", inputs: ["tier", "velocity_1h"], outputs: [], actions: "" },
        s4: { guard: "", caller: "RiskEngine", nature: "return", callee: "OrderService", message_type: "reply", operation: "", inputs: [], outputs: ["risk_score", "ALLOW"], actions: "" },
        s5: { guard: "", caller: "OrderService", nature: "return", callee: "WebClient", message_type: "reply", operation: "order_created", inputs: [], outputs: ["order_id"], actions: "" }
      },
      external_layout: {
        show_diagram_frame: true
      }
    }
  }
];
