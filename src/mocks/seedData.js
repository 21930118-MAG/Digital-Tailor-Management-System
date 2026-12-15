const relativeDate = (days) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
export function createSeedData() {
  const customers = [
    {
      id: "c1",
      name: "Leila Haddad",
      email: "leila@example.com",
      phone: "+961 70 555 014",
      notes: "Prefers a relaxed fit.",
    },
    {
      id: "c2",
      name: "Omar Faris",
      email: "omar@example.com",
      phone: "+961 71 555 026",
      notes: "Shop customer. No login account.",
    },
    {
      id: "c3",
      name: "Maya Nasser",
      email: "maya@example.com",
      phone: "+961 76 555 032",
      notes: "Eveningwear customer.",
    },
  ];
  const accounts = [
    {
      id: "a1",
      name: "Leila Haddad",
      email: "customer@thegoodfit.demo",
      password: "Tailor123!",
      role: "customer",
      customerId: "c1",
      active: true,
    },
    {
      id: "a2",
      name: "Nour Mansour",
      email: "helper@thegoodfit.demo",
      password: "Tailor123!",
      role: "helper",
      active: true,
    },
    {
      id: "a3",
      name: "Rami Khalil",
      email: "senior@thegoodfit.demo",
      password: "Tailor123!",
      role: "senior",
      active: true,
    },
    {
      id: "a4",
      name: "Maya Nasser",
      email: "maya@thegoodfit.demo",
      password: "Tailor123!",
      role: "customer",
      customerId: "c3",
      active: true,
    },
  ];
  const fabrics = [
    {
      id: "f1",
      name: "Natural Linen",
      material: "Linen",
      color: "Oat",
      price: 24,
      threshold: 5,
      image: "/images/linen.jpg",
      description: "Airy, tactile linen with an easy, natural drape.",
    },
    {
      id: "f2",
      name: "Midnight Wool",
      material: "Wool",
      color: "Navy",
      price: 48,
      threshold: 4,
      image: "/images/wool.jpg",
      description: "A refined suiting wool with a soft, structured finish.",
    },
    {
      id: "f3",
      name: "Rose Silk",
      material: "Silk",
      color: "Rose",
      price: 38,
      threshold: 4,
      image: "/images/silk.jpg",
      description: "Fluid silk for occasionwear and considered details.",
    },
    {
      id: "f4",
      name: "Everyday Cotton",
      material: "Cotton",
      color: "Ivory",
      price: 16,
      threshold: 5,
      image: "/images/cotton.jpg",
      description: "Soft, dependable cotton for everyday pieces.",
    },
  ];
  const designs = [
    {
      id: "d1",
      name: "The Everyday Blazer",
      category: "Suits & Jackets",
      description: "A softly structured silhouette, made for your everyday.",
      image: "/images/blazer.jpg",
      published: true,
      archived: false,
    },
    {
      id: "d2",
      name: "The Linen Edit",
      category: "Everyday Wear",
      description: "Relaxed lines and breathable fabrics, tailored to you.",
      image: "/images/linen-look.jpg",
      published: true,
      archived: false,
    },
    {
      id: "d3",
      name: "The Evening Dress",
      category: "Occasionwear",
      description: "An elegant, flowing piece for moments that matter.",
      image: "/images/dress.jpg",
      published: true,
      archived: false,
    },
  ];
  const base = {
    source: "Web",
    createdBy: "a1",
    assignedTo: "a2",
    instructions: "A comfortable fit with a clean finish.",
    designId: "d1",
    garment: "Blazer",
    intakeMethod: "Shop Drop-Off",
    measurements: [
      {
        id: "m1",
        time: new Date().toISOString(),
        actorId: "a2",
        values: { Chest: 92, Waist: 76, Shoulder: 40, Sleeve: 58 },
      },
    ],
    payments: [],
    fittings: [],
    history: [],
    fabricLines: [],
    trackingRevoked: false,
    trackingExpires: relativeDate(120),
  };
  const definitions = [
    ["AT-1001", "c1", "Custom Tailoring", "In Progress", 180, 5],
    ["AT-1002", "c2", "Repair Or Alteration", "Awaiting Garment", null, null],
    ["AT-1003", "c3", "Custom Tailoring", "Adjustments Required", 260, 3],
    ["AT-1004", "c1", "Repair Or Alteration", "Ready For Collection", 35, -1],
    ["AT-1005", "c2", "Custom Tailoring", "Queued", 150, -3],
    ["AT-1006", "c3", "Custom Tailoring", "Draft", null, null],
    ["AT-1007", "c1", "Fabric Sale", "Ready For Collection", 60, 1],
  ];
  const orders = definitions.map(
    ([id, customerId, type, status, price, days], i) => ({
      ...structuredClone(base),
      id,
      customerId,
      type,
      status,
      price,
      expectedDate: days == null ? null : relativeDate(days),
      source: i % 2 ? "In Store" : "Web",
      createdBy: i % 2 ? "a2" : "a1",
      createdAt: relativeDate(-8 + i),
      trackingToken: "private-" + id.toLowerCase() + "-7f9c",
      history: [
        {
          id: "h" + i,
          action: "Order Created",
          note: "Recorded in the studio demo.",
          actorId: i % 2 ? "a2" : "a1",
          time: new Date(relativeDate(-8 + i) + "T10:00:00").toISOString(),
        },
      ],
    }),
  );
  orders[0].fabricLines = [
    {
      fabricId: "f2",
      quantity: 3,
      pricePerMetre: 48,
      reserved: true,
      consumed: false,
    },
  ];
  orders[0].payments = [
    {
      id: "p1",
      amount: 60,
      method: "Cash",
      time: new Date().toISOString(),
      actorId: "a3",
      reference: "RCPT-001",
    },
  ];
  orders[1].intakeMethod = "Mail";
  orders[1].instructions =
    "Shorten the sleeves of a wool coat. Garment is being mailed.";
  orders[2].fittings = [
    {
      id: "fit1",
      date: relativeDate(-1),
      time: "14:00",
      outcome: "Adjustments Required",
      notes: "Take in the waist by 2 cm.",
      actorId: "a2",
    },
    {
      id: "fit2",
      date: relativeDate(2),
      time: "11:00",
      outcome: "Scheduled",
      notes: "Second fitting after adjustments.",
      actorId: "a3",
    },
  ];
  orders[3].payments = [
    {
      id: "p2",
      amount: 10,
      method: "Cash",
      time: new Date().toISOString(),
      actorId: "a3",
      reference: "RCPT-002",
    },
  ];
  orders[6].fabricLines = [
    {
      fabricId: "f1",
      quantity: 2.5,
      pricePerMetre: 24,
      reserved: true,
      consumed: false,
    },
  ];
  const movements = fabrics.map((f, i) => ({
    id: "open" + i,
    fabricId: f.id,
    physicalChange: [24, 18, 2.5, 30][i],
    reservationChange: 0,
    actorId: "a3",
    reason: "Opening Stock",
    time: new Date().toISOString(),
  }));
  movements.push(
    {
      id: "reserve1",
      fabricId: "f2",
      physicalChange: 0,
      reservationChange: 3,
      actorId: "a3",
      reason: "Order Confirmation",
      orderId: "AT-1001",
      time: new Date().toISOString(),
    },
    {
      id: "reserve2",
      fabricId: "f1",
      physicalChange: 0,
      reservationChange: 2.5,
      actorId: "a3",
      reason: "Order Confirmation",
      orderId: "AT-1007",
      time: new Date().toISOString(),
    },
  );
  return {
    version: 1,
    customers,
    accounts,
    fabrics,
    designs,
    orders,
    movements,
    processedKeys: [],
    nextOrder: 1008,
  };
}
