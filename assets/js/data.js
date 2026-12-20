window.BC_DATA = {
  brand: "Bandikui Taxi",
  founder: "Mr. Nirmal Sharma",
  domain: "https://bandikuitaxi.github.io/Bandikui-Taxi",
  phoneDisplay: "+91 80940 06019",
  phoneRaw: "8094006019",
  whatsapp: "918094006019",
  email: "nkspandit063@gmail.com",
  address: "Near Railway Station & Taxi Stand, Bandikui, Dausa, Rajasthan 303313",
  mapsUrl: "https://maps.app.goo.gl/t37sC3Nw535McnMA7",

  pickups: [
    { name: "Bandikui Railway Station (Exit Gate, Platform 1)", tag: "Recommended • Low Traffic", alias: "exit gate platform 1 railway station" },
    { name: "Bandikui Railway Station (Main Gate)", tag: "Main Station", alias: "main gate station" },
    { name: "Bandikui Taxi Stand", tag: "City Center", alias: "taxi stand" },
    { name: "Agra Phatak, Bandikui", tag: "Crossing", alias: "agra phatak" },
    { name: "Bandikui Bus Stand", tag: "Bus Stand", alias: "bus stand" },
    { name: "Baswa Road, Bandikui", tag: "Highway Link", alias: "baswa road" },
    { name: "Sikandra Road, Bandikui", tag: "NH-21 Link", alias: "sikandra road" },
    { name: "Railway Colony, Bandikui", tag: "Residential", alias: "railway colony" },
    { name: "Court Road / Collectorate, Bandikui", tag: "Town Area", alias: "court road" }
  ],

  fleet: [
    {
      id: "other",
      name: "Maruti Eeco / Van (7–8 Seater)",
      shortName: "Maruti Eeco / Van",
      maxPax: 8,
      seats: "7–8 Guests",
      luggage: "3–4 Bags",
      nonAcRate: 10,
      acRate: 12,
      minFare: 300,
      img: "assets/img/fleet-eeco.jpg",
      bestFor: "Most popular 7–8 seater Maruti Eeco & Van rides for Balaji darshan, family trips & station pickups."
    },
    {
      id: "hatchback",
      name: "Hatchback (Swift / WagonR)",
      shortName: "Hatchback",
      maxPax: 4,
      seats: "Up to 4 Guests",
      luggage: "2 Bags",
      nonAcRate: 11,
      acRate: 12,
      minFare: 300,
      img: "assets/img/fleet-hatchback.jpg",
      bestFor: "Quick station drops, solo riders & nearby temple visits."
    },
    {
      id: "sedan",
      name: "Comfort Sedan (Dzire / Amaze)",
      shortName: "Sedan",
      maxPax: 4,
      seats: "Up to 4 Guests",
      luggage: "3 Large Bags",
      nonAcRate: 12,
      acRate: 14,
      minFare: 400,
      img: "assets/img/fleet-sedan.jpg",
      bestFor: "Jaipur / Delhi airport transfers & comfortable family highway rides."
    },
    {
      id: "suv",
      name: "Family SUV (Ertiga / Innova)",
      shortName: "SUV (6-7 Seater)",
      maxPax: 7,
      seats: "5–7 Guests",
      luggage: "5 Bags",
      nonAcRate: 15,
      acRate: 17,
      minFare: 600,
      img: "assets/img/fleet-suv.jpg",
      bestFor: "Family pilgrimages, group heritage tours & multi-day outstation trips."
    },
    {
      id: "tempo",
      name: "Tempo Traveller (12-17 Seater)",
      shortName: "Tempo Traveller",
      maxPax: 17,
      seats: "8–17 Guests",
      luggage: "12+ Bags",
      nonAcRate: 21,
      acRate: 24,
      minFare: 1500,
      img: "assets/img/fleet-tempo.jpg",
      bestFor: "Large family yatras, wedding guest shuttles & group tours."
    }
  ],

  packages: [
    {
      id: 1,
      name: "Balaji Darshan",
      route: "Bandikui → Mehndipur Balaji → Bandikui",
      km: 70,
      hours: "3–4 hrs",
      popular: true
    },
    {
      id: 2,
      name: "Heritage Circuit",
      route: "Bandikui → Abhaneri → Mehndipur Balaji → Bandikui",
      km: 85,
      hours: "5–6 hrs",
      popular: true
    },
    {
      id: 3,
      name: "Abhaneri Day Trip",
      route: "Bandikui → Abhaneri → Bhandarej → Bandikui",
      km: 65,
      hours: "3–4 hrs",
      popular: false
    },
    {
      id: 4,
      name: "Bhangarh & Sariska",
      route: "Bandikui → Bhangarh → Sariska → Bandikui",
      km: 150,
      hours: "6–7 hrs",
      popular: false
    }
  ],

  destinations: [
    {
      id: "mehndipur-balaji",
      name: "Mehndipur Balaji Temple",
      km: 35,
      duration: "45 mins",
      category: "temple",
      tag: "Pilgrimage",
      highlight: "Top Devotee Route",
      mapQuery: "Mehndipur Balaji Temple, Rajasthan",
      desc: "Direct pickup from Bandikui Junction to Mehndipur Balaji Temple with patient return waiting."
    },
    {
      id: "abhaneri",
      name: "Abhaneri Chand Baori & Harshat Mata",
      km: 7,
      duration: "15 mins",
      category: "heritage",
      tag: "Heritage",
      highlight: "Closest Landmark",
      mapQuery: "Chand Baori Step Well Abhaneri, Rajasthan",
      desc: "Iconic 1,000-year-old stepwell and Harshat Mata Temple—just 7 km from Bandikui Junction."
    },
    {
      id: "bhangarh",
      name: "Bhangarh Fort",
      km: 34,
      duration: "50 mins",
      category: "heritage",
      tag: "Heritage",
      highlight: "Historic Fort",
      mapQuery: "Bhangarh Fort, Alwar, Rajasthan",
      desc: "17th-century heritage fort in the Aravalli hills—just 34 km by road from Bandikui."
    },
    {
      id: "dausa",
      name: "Dausa City & District HQ",
      km: 35,
      duration: "40 mins",
      category: "city",
      tag: "Local & City",
      highlight: "Express Link",
      mapQuery: "Dausa, Rajasthan",
      desc: "Quick rides for court visits, hospitals, exams, and Delhi-Mumbai Expressway access."
    },
    {
      id: "narayani-mata",
      name: "Narayani Mata Temple (Alwar)",
      km: 30,
      duration: "45 mins",
      category: "temple",
      tag: "Pilgrimage",
      highlight: "Aravalli Valley",
      mapQuery: "Narayani Mata Temple, Rajgarh, Rajasthan",
      desc: "Peaceful 30 km valley temple route near Rajgarh/Sariska with experienced local hill-road drivers."
    },
    {
      id: "sariska",
      name: "Sariska Tiger Reserve & Pandupol",
      km: 62,
      duration: "1 hr 25 mins",
      category: "wildlife",
      tag: "Wildlife",
      highlight: "Safari Gate Pickup",
      mapQuery: "Sariska Tiger Reserve, Rajasthan",
      desc: "Early-morning safari gate transfers and Pandupol Hanuman Temple darshan cabs from Bandikui."
    },
    {
      id: "jaipur-airport",
      name: "Jaipur City & Airport (JAI)",
      km: 90,
      duration: "1 hr 20 mins",
      category: "city",
      tag: "Airport & City",
      highlight: "On-Time Flight Drops",
      mapQuery: "Jaipur International Airport, Rajasthan",
      desc: "24/7 expressway & NH-21 drops to Jaipur Airport, Sindhi Camp, SMS Hospital & Pink City."
    },
    {
      id: "ranthambore",
      name: "Ranthambore National Park",
      km: 142,
      duration: "2 hrs 30 mins",
      category: "wildlife",
      tag: "Wildlife",
      highlight: "Jungle Safari",
      mapQuery: "Ranthambore National Park, Sawai Madhopur, Rajasthan",
      desc: "Direct cab transfers from Bandikui to Sawai Madhopur / Ranthambore zone resorts."
    },
    {
      id: "agra",
      name: "Agra Taj Mahal & Fatehpur Sikri",
      km: 155,
      duration: "2 hrs 45 mins",
      category: "heritage",
      tag: "Outstation",
      highlight: "Same-Day Taj Tour",
      mapQuery: "Taj Mahal, Agra, Uttar Pradesh",
      desc: "Clean AC sedans and SUVs for Agra sightseeing, Taj Mahal visits & smooth evening return."
    },
    {
      id: "khatu-shyam",
      name: "Khatu Shyam Ji Temple",
      km: 162,
      duration: "3 hrs",
      category: "temple",
      tag: "Pilgrimage",
      highlight: "Shyam Darshan",
      mapQuery: "Khatu Shyam Ji Temple, Rajasthan",
      desc: "Comfortable family Eeco, AC Sedans & Ertiga SUVs with optional Salasar Balaji combo route."
    },
    {
      id: "delhi",
      name: "Delhi NCR & IGI Airport (DEL)",
      km: 218,
      duration: "3 hrs 30 mins",
      category: "city",
      tag: "Outstation / Airport",
      highlight: "Expressway Direct",
      mapQuery: "Indira Gandhi International Airport, New Delhi",
      desc: "Fast rides via Delhi-Mumbai Expressway straight to Terminal 1/2/3, Gurugram or Noida."
    },
    {
      id: "ajmer-pushkar",
      name: "Ajmer Sharif & Pushkar",
      km: 225,
      duration: "4 hrs 15 mins",
      category: "temple",
      tag: "Pilgrimage",
      highlight: "Sacred Circuit",
      mapQuery: "Ajmer Sharif Dargah, Rajasthan",
      desc: "Multi-day and same-day family cabs to Ajmer Dargah, Ana Sagar & Pushkar Brahma Temple."
    },
    {
      id: "salasar-balaji",
      name: "Salasar Balaji Temple",
      km: 234,
      duration: "4 hrs 30 mins",
      category: "temple",
      tag: "Pilgrimage",
      highlight: "2-Temple Yatra",
      mapQuery: "Salasar Balaji Temple, Rajasthan",
      desc: "Same-day or 2-day pilgrimage packages combining Khatu Shyam Ji and Salasar Balaji."
    }
  ],

  guides: [
    { slug: "mehndipur-balaji-cab-guide.html", title: "Bandikui to Mehndipur Balaji Cab Guide: Timings, Distance & Return Fares", category: "Pilgrimage", readTime: "4 min read", excerpt: "Station exit tips, early-morning aarti timings, waiting packages, and round-trip fares from Bandikui Junction." },
    { slug: "abhaneri-bhangarh-day-tour.html", title: "Abhaneri Chand Baori & Bhangarh Fort One-Day Cab Itinerary", category: "Heritage", readTime: "5 min read", excerpt: "Combine Rajasthan's deepest geometric stepwell at Abhaneri with Bhangarh Fort in one smooth loop." },
    { slug: "khatu-shyam-ji-yatra-from-bandikui.html", title: "Bandikui to Khatu Shyam Ji Taxi Planning & Best Departure Hours", category: "Pilgrimage", readTime: "4 min read", excerpt: "Highway route, Ekadashi crowd timings, and fixed return vs one-way cab fares for families." },
    { slug: "salasar-balaji-khatu-shyam-combo.html", title: "Khatu Shyam Ji & Salasar Balaji Combo Yatra from Bandikui", category: "Pilgrimage", readTime: "5 min read", excerpt: "How to cover both sacred temples comfortably in 1 or 2 days with a dedicated family cab." },
    { slug: "narayani-mata-temple-cab-guide.html", title: "Bandikui to Narayani Mata Temple Cab Guide: Route & Hill Tips", category: "Pilgrimage", readTime: "3 min read", excerpt: "30 km scenic drive through Alwar hills with verified local drivers and flexible darshan waiting." },
    { slug: "sariska-wildlife-cab-tips.html", title: "How to Reach Sariska Tiger Reserve & Pandupol from Bandikui", category: "Wildlife", readTime: "4 min read", excerpt: "Early-morning gate check-in timings, Pandupol Tuesday darshan rules, and station pickup tips." },
    { slug: "jaipur-delhi-airport-transfers.html", title: "Jaipur (JAI) & Delhi (DEL) Airport Cabs from Bandikui: Fixed Rates", category: "Airport", readTime: "4 min read", excerpt: "Compare Jaipur–Bandikui Expressway and Delhi-Mumbai Expressway travel times so you never miss an early flight." },
    { slug: "jaipur-pink-city-day-tour.html", title: "Bandikui to Jaipur Same-Day Sightseeing: Amber Fort, Hawa Mahal & Markets", category: "Heritage", readTime: "5 min read", excerpt: "Complete 10-hour Jaipur sightseeing plan by private AC Sedan or Ertiga starting from Bandikui." },
    { slug: "agra-taj-mahal-fatehpur-sikri-tour.html", title: "Bandikui to Agra Taj Mahal & Fatehpur Sikri Day Tour by Cab", category: "Heritage", readTime: "4 min read", excerpt: "Friday closing notice, morning departure schedule, and highway stops along NH-21." },
    { slug: "ranthambore-national-park-cab.html", title: "Bandikui to Ranthambore Safari Transfers: Routes & Vehicle Options", category: "Wildlife", readTime: "4 min read", excerpt: "Smooth 2.5-hour cab transfers from Bandikui Junction directly to Ranthambore zone hotels." },
    { slug: "ajmer-sharif-pushkar-taxi-guide.html", title: "Bandikui to Ajmer Sharif Dargah & Pushkar Lake Cab Guide", category: "Pilgrimage", readTime: "4 min read", excerpt: "Plan a peaceful 1-day or weekend family visit via Jaipur bypass with clear upfront fares." },
    { slug: "dausa-bandikui-local-station-cabs.html", title: "Bandikui Local Drops, Hospital Visits & Dausa City Quick Cabs", category: "Travel Tips", readTime: "3 min read", excerpt: "10-minute pickup near Railway Station, Agra Phatak, and Sikandra Road via WhatsApp message." },
    { slug: "bandikui-wedding-group-tempo-traveller.html", title: "Booking Ertiga SUVs & Tempo Travellers for Bandikui Weddings & Group Yatras", category: "Travel Tips", readTime: "4 min read", excerpt: "How to coordinate multiple station pickups for wedding guests without confusion." },
    { slug: "local-cabs-vs-ride-apps.html", title: "Why Direct WhatsApp Cabs Beat Surge-Pricing Ride Apps in Bandikui", category: "Travel Tips", readTime: "3 min read", excerpt: "Book in seconds on WhatsApp with clear fixed fares, zero surge, and verified local drivers." }
  ]
};
