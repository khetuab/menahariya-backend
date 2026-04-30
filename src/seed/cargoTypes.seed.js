const CargoType = require('../models/CargoType');

const cargoTypes = [
  {
    name: "General Goods",
    baseRate: 5,
    minFee: 50,
    icon: "general",
    description: "General merchandise and goods",
    isActive: true,
    rules: {
      maxWeight: 100,
      dimensions: "No restrictions"
    }
  },
  {
    name: "Electronics",
    baseRate: 10,
    minFee: 100,
    icon: "electronics",
    description: "Electronic devices and equipment",
    isActive: true,
    rules: {
      maxWeight: 50,
      requiresFragile: true
    }
  },
  {
    name: "Furniture",
    baseRate: 8,
    minFee: 200,
    icon: "furniture",
    description: "Furniture and large items",
    isActive: true,
    rules: {
      maxWeight: 200,
      dimensions: "Oversized items allowed"
    }
  },
  {
    name: "Perishables",
    baseRate: 12,
    minFee: 80,
    icon: "perishables",
    description: "Food items, flowers, etc.",
    isActive: true,
    rules: {
      maxWeight: 100,
      requiresRefrigeration: true
    }
  },
  {
    name: "Documents",
    baseRate: 2,
    minFee: 30,
    icon: "documents",
    description: "Papers, documents, envelopes",
    isActive: true,
    rules: {
      maxWeight: 5,
      maxDimensions: "A3 size"
    }
  },
  {
    name: "Clothing",
    baseRate: 4,
    minFee: 40,
    icon: "clothing",
    description: "Clothes and textiles",
    isActive: true,
    rules: {
      maxWeight: 50,
      requiresWaterproof: true
    }
  }
];

const seedCargoTypes = async () => {
  try {
    await CargoType.deleteMany({});
    await CargoType.insertMany(cargoTypes);
    console.log('✅ Cargo types seeded successfully');
  } catch (error) {
    console.error('❌ Error seeding cargo types:', error);
  }
};

module.exports = seedCargoTypes;