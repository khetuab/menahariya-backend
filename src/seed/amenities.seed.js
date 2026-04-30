const Amenity = require('../models/Amenity');

const amenities = [
  {
    name: "Air Conditioning",
    description: "Climate controlled environment",
    icon: "ac_unit",
    isAvailable: true,
    category: "comfort"
  },
  {
    name: "WiFi",
    description: "High-speed internet",
    icon: "wifi",
    isAvailable: true,
    category: "connectivity"
  },
  {
    name: "USB Charging",
    description: "USB ports at each seat",
    icon: "usb",
    isAvailable: true,
    category: "connectivity"
  },
  {
    name: "Entertainment System",
    description: "Personal TV screens",
    icon: "tv",
    isAvailable: true,
    category: "entertainment"
  },
  {
    name: "Restroom",
    description: "Onboard toilet facilities",
    icon: "wc",
    isAvailable: true,
    category: "facility"
  },
  {
    name: "Snacks",
    description: "Complimentary snacks",
    icon: "fastfood",
    isAvailable: true,
    category: "refreshments"
  },
  {
    name: "Beverages",
    description: "Complimentary drinks",
    icon: "local_drink",
    isAvailable: true,
    category: "refreshments"
  },
  {
    name: "Blanket",
    description: "Comfortable blankets",
    icon: "airline_seat_individual_suite",
    isAvailable: true,
    category: "comfort"
  },
  {
    name: "Power Outlet",
    description: "AC power outlets",
    icon: "power",
    isAvailable: true,
    category: "connectivity"
  },
  {
    name: "Reclining Seat",
    description: "Fully reclining seats",
    icon: "airline_seat_recline_normal",
    isAvailable: true,
    category: "comfort"
  }
];

const seedAmenities = async () => {
  try {
    await Amenity.deleteMany({});
    await Amenity.insertMany(amenities);
    console.log('✅ Amenities seeded successfully');
  } catch (error) {
    console.error('❌ Error seeding amenities:', error);
  }
};

module.exports = seedAmenities;