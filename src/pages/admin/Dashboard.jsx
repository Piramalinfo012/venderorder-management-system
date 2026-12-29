import { useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowRight, Building2, FileText, Globe2, Layers3,
  MapPinned, PhoneCall, Search, ShieldCheck, TrendingUp, Package, Map
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { fetchVendorsCached, getProductTags } from "../../utils/vendorData";
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement,
  LineElement, Title, Tooltip, Filler, Legend
} from 'chart.js';
import { Line } from 'react-chartjs-2';

ChartJS.register(
  CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Filler, Legend
);

const formatDateTime = (value) => {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(date);
};

// High-end animation variants
const fadeInUp = {
  hidden: { opacity: 0, y: 40 },
  visible: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 260, damping: 20 } }
};

const staggerContainer = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.1, delayChildren: 0.1 } }
};

const scaleIn = {
  hidden: { opacity: 0, scale: 0.92 },
  visible: { opacity: 1, scale: 1, transition: { duration: 0.5, ease: "easeOut" } }
};

const Dashboard = () => {
  const navigate = useNavigate();
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState("");

  useEffect(() => {
    const fetchVendors = async () => {
      try {
        setLoading(true);
        setError(null);
        const { vendors: vendorRecords, updated } = await fetchVendorsCached();
        setVendors(vendorRecords);
        setLastUpdated(updated || "");
      } catch (fetchError) {
        console.error("Error fetching dashboard data:", fetchError);
        setError(fetchError.message || "Unable to load dashboard");
      } finally {
        setLoading(false);
      }
    };
    fetchVendors();
  }, []);

  const insights = useMemo(() => {
    const stateCounts = {};
    const productCounts = {};

    vendors.forEach((vendor) => {
      if (vendor.stateName) {
        stateCounts[vendor.stateName] = (stateCounts[vendor.stateName] || 0) + 1;
      }
      getProductTags(vendor.productsTheySell).forEach((tag) => {
        productCounts[tag] = (productCounts[tag] || 0) + 1;
      });
    });

    const topStates = Object.entries(stateCounts)
      .sort((left, right) => right[1] - left[1])
      .slice(0, 7) // Extended limit for better chart visualization
      .map(([name, count]) => ({ name, count }));

    const topProducts = Object.entries(productCounts)
      .sort((left, right) => right[1] - left[1])
      .slice(0, 8)
      .map(([name, count]) => ({ name, count }));

    return {
      totalVendors: vendors.length,
      activeContacts: vendors.filter((vendor) => vendor.whatsappNumber).length,
      gstReady: vendors.filter((vendor) => vendor.gstNumber).length,
      statesCovered: Object.keys(stateCounts).length,
      topStates,
      topProducts,
    };
  }, [vendors]);

  const headlineCards = [
    {
      label: "Vendor Records",
      value: insights.totalVendors,
      note: "Live synced operational base",
      icon: Building2,
      from: "from-indigo-500", to: "to-purple-600", shadow: "shadow-indigo-500/30"
    },
    {
      label: "States Covered",
      value: insights.statesCovered,
      note: "Regional business spread",
      icon: Globe2,
      from: "from-emerald-400", to: "to-teal-600", shadow: "shadow-emerald-500/30"
    },
    {
      label: "GST Available",
      value: insights.gstReady,
      note: "Tax-ready vendor profiles",
      icon: ShieldCheck,
      from: "from-amber-400", to: "to-orange-500", shadow: "shadow-orange-500/30"
    },
    {
      label: "Contactable",
      value: insights.activeContacts,
      note: "Whatsapp-enabled contacts",
      icon: PhoneCall,
      from: "from-pink-500", to: "to-rose-600", shadow: "shadow-rose-500/30"
    },
  ];

  const quickActions = [
    {
      label: "Vendor Directory", description: "Search and filter parties", icon: Search,
      action: () => navigate("/party-search"),
      style: "bg-white text-slate-900 border-transparent shadow-xl",
    },
    {
      label: "Quotations", description: "Manage sales quotations", icon: FileText,
      action: () => navigate("/quotation"),
      style: "bg-cyan-900/40 text-white border border-cyan-500/30 hover:bg-cyan-800/60 shadow-lg backdrop-blur",
    },
    {
      label: "Purchase Orders", description: "Manage vendor POs", icon: Package,
      action: () => navigate("/purchase-order"),
      style: "bg-cyan-900/40 text-white border border-cyan-500/30 hover:bg-cyan-800/60 shadow-lg backdrop-blur",
    },
  ];

  // Chart Configuration
  const chartData = {
    labels: insights.topStates.map(s => s.name),
    datasets: [
      {
        fill: true,
        label: 'Vendor Reach',
        data: insights.topStates.map(s => s.count),
        borderColor: '#0284c7', // Sky 600
        backgroundColor: (context) => {
          const chart = context.chart;
          const { ctx, chartArea } = chart;
          if (!chartArea) return null;
          const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
          gradient.addColorStop(0, 'rgba(56, 189, 248, 0.6)'); // Sky 400 with opacity
          gradient.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
          return gradient;
        },
        borderWidth: 3,
        pointBackgroundColor: '#ffffff',
        pointBorderColor: '#0284c7',
        pointHoverBackgroundColor: '#0369a1', // Sky 700
        pointHoverBorderColor: '#ffffff',
        pointBorderWidth: 2,
        pointHoverBorderWidth: 3,
        pointRadius: 5,
        pointHoverRadius: 8,
        tension: 0.4 // Smooth splines for beautiful rendering
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    onClick: (_event, elements) => {
      if (elements && elements.length > 0) {
        const idx = elements[0].index;
        const stateName = insights.topStates[idx]?.name;
        if (stateName) {
          navigate(`/party-search?state=${encodeURIComponent(stateName)}`);
        }
      }
    },
    onHover: (event, chartElement) => {
      if (event?.native?.target) {
        event.native.target.style.cursor = chartElement.length ? 'pointer' : 'default';
      }
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: 'rgba(15, 23, 42, 0.85)',
        titleColor: '#e0f2fe',
        bodyColor: '#ffffff',
        titleFont: { size: 14, family: "'Inter', sans-serif", weight: 'bold' },
        bodyFont: { size: 14, family: "'Inter', sans-serif" },
        padding: 14,
        cornerRadius: 16,
        displayColors: false,
        borderWidth: 1,
        borderColor: 'rgba(56,189,248,0.2)'
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: 'rgba(241, 245, 249, 0.6)', drawBorder: false },
        ticks: { color: '#94a3b8', font: { family: "'Inter', sans-serif", size: 11 }, padding: 10 }
      },
      x: {
        grid: { display: false, drawBorder: false },
        ticks: { color: '#64748b', font: { family: "'Inter', sans-serif", size: 11, weight: '500' }, padding: 10 }
      }
    },
    interaction: { intersect: false, mode: 'index' },
  };


  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 lg:px-8 flex flex-col gap-6">
        <div className="h-[400px] animate-pulse rounded-[2.5rem] bg-slate-200" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-44 animate-pulse rounded-[2.5rem] bg-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] px-4">
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="w-full max-w-2xl rounded-[2.5rem] border border-red-100 bg-white p-10 text-center shadow-2xl shadow-red-100">
          <h1 className="text-2xl font-bold text-slate-900">Dashboard load failed</h1>
          <p className="mt-3 text-sm leading-6 text-slate-500">{error}</p>
          <button onClick={() => window.location.reload()} className="mt-6 rounded-2xl bg-slate-900 px-6 py-4 text-sm font-semibold text-white transition hover:bg-slate-800 hover:-translate-y-1">
            Retry dashboard
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <motion.div initial="hidden" animate="visible" variants={staggerContainer} className="min-h-screen bg-[#f4f7f9] px-2 py-3 sm:px-4">
      <div className="w-full space-y-4">
        
        {/* Dynamic Hero Section */}
        <motion.section variants={scaleIn} className="relative overflow-hidden rounded-2xl bg-[linear-gradient(135deg,#020617,#0f172a_40%,#0369a1_100%)] p-4 text-white shadow-xl shadow-sky-900/10 sm:p-5">
          {/* Animated Background Elements */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <motion.div animate={{ rotate: 360 }} transition={{ duration: 150, repeat: Infinity, ease: "linear" }} className="absolute -right-[20%] -top-[50%] h-[1000px] w-[1000px] rounded-full bg-[radial-gradient(circle_at_center,rgba(56,189,248,0.1)_0%,transparent_60%)]" />
            <motion.div animate={{ rotate: -360 }} transition={{ duration: 200, repeat: Infinity, ease: "linear" }} className="absolute -bottom-[50%] -left-[20%] h-[800px] w-[800px] rounded-full bg-[radial-gradient(circle_at_center,rgba(14,165,233,0.1)_0%,transparent_60%)]" />
            <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:3rem_3rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)]" />
          </div>

          <div className="relative z-10 grid gap-4 xl:grid-cols-[1fr_270px] xl:items-center">
            <div className="flex flex-col justify-center space-y-4">
              <div className="space-y-1.5">
                <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 }} className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-400/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-sky-200 backdrop-blur-sm">
                  <Activity className="h-3 w-3" /> Live System Command
                </motion.div>
                <h1 className="text-2xl font-black tracking-tight sm:text-4xl text-transparent bg-clip-text bg-gradient-to-r from-white via-sky-100 to-sky-300">
                  Global Dashboard
                </h1>
                <p className="max-w-2xl text-xs sm:text-sm text-sky-100/80 leading-relaxed font-light">
                  Seamlessly orchestrate your vendor directory, generate stunning quotations, and manage dynamic purchase orders all from one powerful command center.
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {quickActions.map((item, idx) => (
                  <motion.button custom={idx} variants={fadeInUp} whileHover={{ scale: 1.02, y: -2 }} whileTap={{ scale: 0.98 }} key={item.label} onClick={item.action} className={`group relative flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 transition-all duration-300 ${item.style}`}>
                    <div className="rounded-lg bg-black/10 p-2 backdrop-blur-md">
                      <item.icon className="h-4 w-4" />
                    </div>
                    <div className="text-left pr-4">
                      <p className="text-xs sm:text-sm font-bold tracking-wide">{item.label}</p>
                      <p className="text-[11px] font-medium opacity-75">{item.description}</p>
                    </div>
                    <ArrowRight className="absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 opacity-0 transition-all duration-300 group-hover:translate-x-1 group-hover:opacity-100" />
                  </motion.button>
                ))}
              </div>
            </div>

            <motion.div variants={fadeInUp} onClick={() => navigate("/party-search")} className="group relative cursor-pointer overflow-hidden rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-2xl transition hover:bg-white/10">
              <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-sky-500/20 blur-3xl transition duration-500 group-hover:bg-sky-400/30" />
              <div className="relative z-10 flex flex-col h-full justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-sky-300">Network Pulse</p>
                  <p className="mt-1.5 text-4xl font-black tabular-nums text-white drop-shadow-sm">{insights.totalVendors}</p>
                  <p className="text-xs font-medium text-sky-100/75">total synced records</p>
                </div>
                <div className="rounded-xl bg-black/25 p-3 backdrop-blur-md">
                  <div className="flex items-center gap-1.5 mb-0.5 text-sky-200">
                    <Activity className="h-3.5 w-3.5" />
                    <p className="text-[10px] font-bold uppercase tracking-wider">Last Sync</p>
                  </div>
                  <p className="text-xs font-medium text-white">{formatDateTime(lastUpdated)}</p>
                </div>
              </div>
            </motion.div>
          </div>
        </motion.section>

        {/* Ultra-Premium Stats Grid */}
        <motion.section variants={staggerContainer} className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {headlineCards.map((card) => (
            <motion.article key={card.label} variants={fadeInUp} whileHover={{ y: -3, scale: 1.01 }} onClick={() => navigate("/party-search")} className="group relative cursor-pointer overflow-hidden rounded-2xl bg-white p-[1px] shadow-sm transition-all duration-300 hover:shadow-lg">
              <div className={`absolute inset-0 bg-gradient-to-br ${card.from} ${card.to} opacity-10 transition-opacity duration-500 group-hover:opacity-20`} />
              <div className="relative h-full overflow-hidden rounded-[15px] bg-white p-3.5 sm:p-4 backdrop-blur-3xl">
                <div className={`absolute -right-8 -top-8 h-24 w-24 rounded-full bg-gradient-to-br ${card.from} ${card.to} opacity-20 blur-2xl transition-all duration-500 group-hover:scale-150 group-hover:opacity-40`} />
                <div className="relative z-10 flex items-center gap-3.5">
                  <div className={`shrink-0 rounded-xl bg-gradient-to-br ${card.from} ${card.to} p-2.5 text-white shadow-md ${card.shadow}`}>
                    <card.icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-2xl sm:text-3xl font-black tracking-tight text-slate-800 tabular-nums">
                      {card.value}
                    </p>
                    <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">
                      {card.label}
                    </p>
                  </div>
                </div>
              </div>
            </motion.article>
          ))}
        </motion.section>

        {/* Beautiful Charts Layout */}
        <motion.section variants={staggerContainer} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          
          {/* Geograhic Area Covered Chart */}
          <motion.article variants={fadeInUp} className="group flex flex-col rounded-2xl border border-white/60 bg-white p-4 sm:p-5 shadow-[0_10px_40px_-20px_rgba(0,0,0,0.1)] transition-transform hover:-translate-y-0.5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.22em] text-sky-500">
                  Area Covered
                </p>
                <h2 className="mt-0.5 text-lg sm:text-xl font-black tracking-tight text-slate-900">
                  Geographic Footprint
                </h2>
              </div>
              <div className="rounded-full bg-sky-50 p-2.5 transition-transform group-hover:scale-110 group-hover:bg-sky-100">
                <Map className="h-5 w-5 text-sky-600" />
              </div>
            </div>
            <div className="mt-4 flex-1 h-56">
              <Line data={chartData} options={chartOptions} />
            </div>
          </motion.article>

          {/* Top Products Grid */}
          <motion.article variants={fadeInUp} className="flex flex-col rounded-2xl border border-white/60 bg-white p-4 sm:p-5 shadow-[0_10px_40px_-20px_rgba(0,0,0,0.1)] transition-transform hover:-translate-y-0.5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.22em] text-violet-500">
                  Product Matrix
                </p>
                <h2 className="mt-0.5 text-lg sm:text-xl font-black tracking-tight text-slate-900">
                  Trending Categories
                </h2>
              </div>
              <div className="rounded-full bg-violet-50 p-2.5 transition-transform group-hover:scale-110 hover:bg-violet-100">
                <Layers3 className="h-5 w-5 text-violet-600" />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5 auto-rows-max overflow-y-auto pr-1" style={{ maxHeight: '224px' }}>
              {insights.topProducts.map((product, index) => (
                <motion.div initial={{ opacity: 0, scale: 0.9 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ delay: index * 0.03 }} key={product.name} onClick={() => navigate(`/party-search?product=${encodeURIComponent(product.name)}`)} className="group relative cursor-pointer overflow-hidden rounded-xl bg-gradient-to-b from-violet-50/50 to-white border border-violet-100/80 p-3 transition-all hover:border-violet-400 hover:shadow-md hover:shadow-violet-200/40 hover:-translate-y-0.5">
                  <p className="relative z-10 text-xs sm:text-sm font-black tracking-tight text-violet-950 line-clamp-1">
                    {product.name}
                  </p>
                  <p className="relative z-10 mt-1 flex items-center gap-1.5 text-[11px] font-bold text-violet-600/80">
                    <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />
                    {product.count} matches
                  </p>
                </motion.div>
              ))}
            </div>
          </motion.article>

        </motion.section>
      </div>
    </motion.div>
  );
};

export default Dashboard;
