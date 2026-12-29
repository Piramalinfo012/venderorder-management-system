import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  BadgeIndianRupee,
  Building2,
  Loader2,
  MapPin,
  Package,
  Phone,
  Search,
  ShieldCheck,
  UserRound,
  X,
  Plus,
  ChevronDown,
  Save,
  CheckCircle2,
  AlertCircle,
  Pencil,
  Trash2,
  Sparkles,
  ExternalLink,
  Globe
} from "lucide-react";
import { fetchVendorsCached, getProductTags } from "../../utils/vendorData";
import { motion, AnimatePresence } from "framer-motion";

// Configuration for POST request
const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyn7g_Mt7zSTjTmukJhpKWokUCZNFb0l6g-bwd5jgUZLpbTBq-f4LviMjBBQlM85XeX/exec";

const formatPurchaseDate = (value) => {
  if (!value) return "No purchase date";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
};

const editDistance = (a, b) => {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
};

const isSimilarMatch = (text, query) => {
  const q = String(query ?? "").trim().toLowerCase();
  if (!q) return true;
  const t = String(text ?? "").trim().toLowerCase();
  if (!t) return false;
  if (t.includes(q)) return true;

  const qTokens = q.split(/[\s,/.-]+/).filter(Boolean);
  const tTokens = t.split(/[\s,/.-]+/).filter(Boolean);
  if (qTokens.length === 0) return true;

  return qTokens.every((qt) =>
    tTokens.some((tt) => {
      if (tt.includes(qt) || (qt.length >= 3 && qt.includes(tt))) return true;
      if (qt.length >= 4 && tt.length >= 4) {
        const maxDist = qt.length >= 7 ? 2 : 1;
        return editDistance(qt, tt) <= maxDist;
      }
      return false;
    })
  );
};

// Animation Variants
const fadeInUp = {
  hidden: { opacity: 0, y: 30 },
  visible: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 24 } }
};

const staggerContainer = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.1 } }
};

const slideInRight = {
  hidden: { opacity: 0, x: "100%" },
  visible: { opacity: 1, x: 0, transition: { type: "spring", damping: 30, stiffness: 300 } },
  exit: { opacity: 0, x: "100%", transition: { duration: 0.2 } }
};


const VendorSearch = () => {
  const [searchParams] = useSearchParams();
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [partyFilter, setPartyFilter] = useState("");
  const [stateFilter, setStateFilter] = useState(() => searchParams.get("state") || "");
  const [productFilter, setProductFilter] = useState(() => searchParams.get("product") || "");
  const [areaFilter, setAreaFilter] = useState("");
  const [productDropdownOpen, setProductDropdownOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const commodityDropdownRef = useRef(null);

  // AI External New Vendor Finder State
  const [aiProvider, setAiProvider] = useState(
    () => localStorage.getItem("vendor-admin:ai-provider") || "gemini"
  );
  const [geminiKey, setGeminiKey] = useState(
    () =>
      import.meta.env.VITE_GEMINI_API_KEY ||
      localStorage.getItem("vendor-admin:gemini-key") ||
      ""
  );
  const [openaiKey, setOpenaiKey] = useState(
    () =>
      import.meta.env.VITE_OPENAI_API_KEY ||
      localStorage.getItem("vendor-admin:openai-key") ||
      ""
  );
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [aiNewVendors, setAiNewVendors] = useState([]);
  const [aiSearching, setAiSearching] = useState(false);
  const [aiSearchError, setAiSearchError] = useState("");
  const [masterProducts, setMasterProducts] = useState([]);
  const [formProductSearch, setFormProductSearch] = useState("");
  const [formProductOpen, setFormProductOpen] = useState(false);
  const [addingProduct, setAddingProduct] = useState(false);
  const formProductRef = useRef(null);

  // New Vendor Form State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState(null); // 'success', 'error', null
  const [editingVendor, setEditingVendor] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [formData, setFormData] = useState({
    "Party Name": "",
    "State Name": "",
    "Billing address": "",
    "Gst Number": "",
    "Contact Person": "",
    "Whatsapp Number Contact Person": "",
    "Products They Sell": "",
    "Last Purchase Date": "",
    "Payment Term": "",
    "Credit Litmit": "",
    "ID": ""
  });

  const fetchVendors = async () => {
    try {
      setLoading(true);
      setError(null);
      const { vendors: vendorRecords } = await fetchVendorsCached();
      setVendors(vendorRecords);
    } catch (fetchError) {
      console.error("Error fetching vendor search data:", fetchError);
      setError(fetchError.message || "Unable to load vendors");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVendors();
  }, []);

  useEffect(() => {
    const fetchProductMaster = async () => {
      try {
        const res = await fetch(
          `${SCRIPT_URL}?sheet=${encodeURIComponent("Product Master")}&t=${Date.now()}`
        );
        if (!res.ok) return;
        const result = await res.json();
        const rows = result.data ?? result.rows ?? result.values ?? [];
        if (!Array.isArray(rows)) return;
        const items = Array.from(
          new Set(
            rows
              .slice(1)
              .map((row) => String((Array.isArray(row) ? row[0] : row) ?? "").trim())
              .filter(Boolean)
          )
        );
        setMasterProducts(items);
      } catch (err) {
        console.error("Product Master fetch error:", err);
      }
    };
    fetchProductMaster();
  }, []);

  useEffect(() => {
    setAiNewVendors([]);
    setAiSearchError("");
  }, [stateFilter, productFilter]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        commodityDropdownRef.current &&
        !commodityDropdownRef.current.contains(event.target)
      ) {
        setProductDropdownOpen(false);
      }
      if (
        formProductRef.current &&
        !formProductRef.current.contains(event.target)
      ) {
        setFormProductOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const productOptions = useMemo(() => {
    const uniqueMap = new Map();
    vendors.forEach((vendor) => {
      getProductTags(vendor.productsTheySell).forEach((tag) => {
        const clean = String(tag || "").trim();
        const key = clean.toLowerCase();
        if (clean && !uniqueMap.has(key)) {
          uniqueMap.set(key, clean);
        }
      });
    });
    return Array.from(uniqueMap.values()).sort((left, right) =>
      left.localeCompare(right, undefined, { sensitivity: "base" })
    );
  }, [vendors]);

  const filteredProductOptions = useMemo(() => {
    if (!productFilter.trim()) return productOptions;
    return productOptions.filter((option) =>
      isSimilarMatch(option, productFilter)
    );
  }, [productFilter, productOptions]);

  const formProductOptions = useMemo(() => {
    const base = masterProducts.length > 0 ? masterProducts : productOptions;
    if (!formProductSearch.trim()) return base;
    return base.filter((opt) => isSimilarMatch(opt, formProductSearch));
  }, [masterProducts, productOptions, formProductSearch]);

  const selectedFormProducts = useMemo(() => {
    return String(formData["Products They Sell"] || "")
      .split(/[\/,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }, [formData["Products They Sell"]]);

  const toggleFormProduct = (product) => {
    const exists = selectedFormProducts.some(
      (p) => p.toLowerCase() === product.toLowerCase()
    );
    const next = exists
      ? selectedFormProducts.filter(
          (p) => p.toLowerCase() !== product.toLowerCase()
        )
      : [...selectedFormProducts, product];
    setFormData((prev) => ({
      ...prev,
      "Products They Sell": next.join("/"),
    }));
  };

  const handleAddMasterProduct = async (rawName) => {
    const clean = String(rawName || "").trim();
    if (!clean || addingProduct) return;

    const existing = masterProducts.find(
      (p) => p.toLowerCase() === clean.toLowerCase()
    );

    if (existing) {
      if (
        !selectedFormProducts.some(
          (p) => p.toLowerCase() === existing.toLowerCase()
        )
      ) {
        toggleFormProduct(existing);
      }
      setFormProductSearch("");
      return;
    }

    try {
      setAddingProduct(true);
      const formPayload = new FormData();
      formPayload.append("action", "insert");
      formPayload.append("sheetName", "Product Master");
      formPayload.append("rowData", JSON.stringify([clean]));

      await fetch(SCRIPT_URL, {
        method: "POST",
        body: formPayload,
        mode: "no-cors",
      });

      setMasterProducts((prev) =>
        prev.some((p) => p.toLowerCase() === clean.toLowerCase())
          ? prev
          : [...prev, clean]
      );
      if (
        !selectedFormProducts.some(
          (p) => p.toLowerCase() === clean.toLowerCase()
        )
      ) {
        toggleFormProduct(clean);
      }
      setFormProductSearch("");
    } catch (err) {
      console.error("Failed to add product to Product Master:", err);
    } finally {
      setAddingProduct(false);
    }
  };

  const filteredVendors = useMemo(() => {
    const normalizedParty = partyFilter.trim().toLowerCase();
    const normalizedProduct = productFilter.trim();

    return vendors.filter((vendor) => {
      const matchesParty =
        !normalizedParty ||
        vendor.partyName?.toLowerCase().includes(normalizedParty) ||
        vendor.contactPerson?.toLowerCase().includes(normalizedParty) ||
        vendor.stateName?.toLowerCase().includes(normalizedParty);

      const matchesState =
        !stateFilter ||
        String(vendor.stateName || "").trim().toLowerCase() ===
          stateFilter.trim().toLowerCase();

      const matchesProduct =
        !normalizedProduct ||
        getProductTags(vendor.productsTheySell).some((tag) =>
          isSimilarMatch(tag, normalizedProduct)
        ) ||
        isSimilarMatch(vendor.productsTheySell, normalizedProduct);

      return matchesParty && matchesState && matchesProduct;
    });
  }, [partyFilter, stateFilter, productFilter, vendors]);

  const areaOptions = useMemo(() => {
    const uniqueMap = new Map();
    vendors.forEach((v) => {
      const clean = String(v.stateName || "").trim();
      const key = clean.toLowerCase();
      if (clean && !uniqueMap.has(key)) {
        uniqueMap.set(key, clean);
      }
    });
    return Array.from(uniqueMap.values()).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: "base" })
    );
  }, [vendors]);

  const aiSuggestions = useMemo(() => {
    const prod = productFilter.trim();
    if (!prod) return { inArea: [], otherAreas: [], areas: [] };

    const productMatches = vendors.filter(
      (vendor) =>
        getProductTags(vendor.productsTheySell).some((tag) =>
          isSimilarMatch(tag, prod)
        ) || isSimilarMatch(vendor.productsTheySell, prod)
    );

    const sortByContact = (list) =>
      [...list].sort((a, b) => {
        const aHasPhone = Boolean(a.whatsappNumber && String(a.whatsappNumber).trim());
        const bHasPhone = Boolean(b.whatsappNumber && String(b.whatsappNumber).trim());
        if (aHasPhone !== bHasPhone) return aHasPhone ? -1 : 1;
        return String(a.partyName || "").localeCompare(String(b.partyName || ""));
      });

    const area = areaFilter.trim() || partyFilter.trim();
    const areas = Array.from(
      new Set(productMatches.map((v) => v.stateName).filter(Boolean))
    );

    if (!area) {
      return {
        inArea: sortByContact(productMatches),
        otherAreas: [],
        areas,
      };
    }

    const inArea = [];
    const otherAreas = [];
    productMatches.forEach((v) => {
      const areaText = `${v.stateName || ""} ${v.billingAddress || ""}`;
      if (isSimilarMatch(areaText, area)) {
        inArea.push(v);
      } else {
        otherAreas.push(v);
      }
    });

    return {
      inArea: sortByContact(inArea),
      otherAreas: sortByContact(otherAreas),
      areas,
    };
  }, [productFilter, areaFilter, partyFilter, vendors]);

  const metrics = useMemo(
    () => ({
      totalVendors: vendors.length,
      matchingResults: filteredVendors.length,
      statesCovered: new Set(vendors.map((vendor) => vendor.stateName).filter(Boolean)).size,
      productsCovered: productOptions.length,
    }),
    [filteredVendors.length, productOptions.length, vendors]
  );

  const clearFilters = () => {
    setPartyFilter("");
    setStateFilter("");
    setProductFilter("");
    setAreaFilter("");
    setAiNewVendors([]);
    setAiSearchError("");
  };

  const handleFindNewVendors = async () => {
    const product = productFilter.trim();
    if (!product) {
      setAiSearchError("Pehle All Products me koi product select ya type karein.");
      return;
    }

    const activeKey = (aiProvider === "openai" ? openaiKey : geminiKey).trim();
    if (!activeKey) {
      setShowKeyInput(true);
      setAiSearchError(
        `Live AI search ke liye ${
          aiProvider === "openai" ? "OpenAI (ChatGPT)" : "Gemini"
        } API key daalein.`
      );
      return;
    }

    try {
      setAiSearching(true);
      setAiSearchError("");
      localStorage.setItem("vendor-admin:ai-provider", aiProvider);
      if (aiProvider === "openai") {
        localStorage.setItem("vendor-admin:openai-key", activeKey);
      } else {
        localStorage.setItem("vendor-admin:gemini-key", activeKey);
      }

      const targetArea =
        [areaFilter.trim(), stateFilter.trim()].filter(Boolean).join(", ") ||
        partyFilter.trim() ||
        "India";
      const extraFocus = partyFilter.trim()
        ? ` matching keyword "${partyFilter.trim()}"`
        : "";
      const existingNames = vendors
        .map((v) => v.partyName)
        .filter(Boolean)
        .slice(0, 40)
        .join(", ");

      const prompt = `Search the web and find 5 real industrial suppliers, dealers, or manufacturers of "${product}"${extraFocus} located specifically in "${targetArea}". Every vendor MUST be located in "${targetArea}" (do NOT return vendors from other states/regions). Do NOT include these existing vendors: ${existingNames}. Return ONLY a valid JSON array (no markdown, no extra text) with objects having keys: "name", "location", "phone", "contactPerson", "source".`;

      let rawText = "";

      if (aiProvider === "openai") {
        const res = await fetch("https://api.openai.com/v1/responses", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${activeKey}`,
          },
          body: JSON.stringify({
            model: "gpt-4o-mini",
            tools: [{ type: "web_search_preview" }],
            input: prompt,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(
            data?.error?.message || `OpenAI request failed (${res.status})`
          );
        }

        rawText =
          data?.output_text ||
          data?.output
            ?.flatMap((item) => item?.content || [])
            ?.map((c) => c?.text || "")
            ?.join("\n") ||
          "";
      } else {
        const geminiEndpoint = activeKey.startsWith("AQ.")
          ? `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
              activeKey
            )}`
          : `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
              activeKey
            )}`;

        const res = await fetch(geminiEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [{ text: prompt }],
              },
            ],
            tools: [{ google_search: {} }],
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(
            data?.error?.message || `Gemini request failed (${res.status})`
          );
        }

        rawText =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || "")
            .join("\n") || "";
      }

      const jsonMatch = rawText.match(/\[[\s\S]*\]/);
      if (!jsonMatch) {
        throw new Error("AI response me structured vendor list nahi mili.");
      }

      const parsed = JSON.parse(jsonMatch[0]);
      if (!Array.isArray(parsed)) {
        throw new Error("Invalid vendor list format.");
      }

      const existingSet = new Set(
        vendors.map((v) => String(v.partyName || "").trim().toLowerCase())
      );
      const fresh = parsed.filter(
        (item) =>
          item?.name &&
          !existingSet.has(String(item.name).trim().toLowerCase())
      );

      setAiNewVendors(fresh);
      if (fresh.length === 0) {
        setAiSearchError("Naye vendors nahi mile, dusra area ya product try karein.");
      }
    } catch (err) {
      setAiSearchError(err.message || "New vendor search failed.");
    } finally {
      setAiSearching(false);
    }
  };

  const handleAddSuggestedVendor = (item) => {
    setEditingVendor(null);
    setFormData({
      "Party Name": item.name || "",
      "State Name": item.location || areaFilter || "",
      "Billing address": item.location || "",
      "Gst Number": "",
      "Contact Person": item.contactPerson || "",
      "Whatsapp Number Contact Person": item.phone || "",
      "Products They Sell": productFilter || "",
      "Last Purchase Date": "",
      "Payment Term": "",
      "Credit Litmit": "",
      "ID": "",
    });
    setSubmitStatus(null);
    setIsAddModalOpen(true);
  };

  const handleCreateNew = () => {
    setEditingVendor(null);
    setFormData({
      "Party Name": "", "State Name": "", "Billing address": "", "Gst Number": "",
      "Contact Person": "", "Whatsapp Number Contact Person": "", "Products They Sell": "",
      "Last Purchase Date": "", "Payment Term": "", "Credit Litmit": "", "ID": ""
    });
    setSubmitStatus(null);
    setIsAddModalOpen(true);
  };

  const handleEdit = (vendor) => {
    setEditingVendor(vendor);
    setFormData({
      "Party Name": vendor.partyName || "",
      "State Name": vendor.stateName || "",
      "Billing address": vendor.billingAddress || "",
      "Gst Number": vendor.gstNumber || "",
      "Contact Person": vendor.contactPerson || "",
      "Whatsapp Number Contact Person": vendor.whatsappNumber || "",
      "Products They Sell": vendor.productsTheySell || "",
      "Last Purchase Date": vendor.lastPurchaseDate || "",
      "Payment Term": vendor.paymentTerm || "",
      "Credit Litmit": vendor.creditLitmit || "",
      "ID": vendor.documentId || vendor.id || ""
    });
    setSubmitStatus(null);
    setIsAddModalOpen(true);
  };

  const handleDelete = async (vendor) => {
    if (!window.confirm(`Are you sure you want to delete ${vendor.partyName || "this vendor"}?`)) return;
    setDeletingId(vendor.id);
    try {
      const payload = new FormData();
      payload.append("action", "delete");
      payload.append("sheetName", "Vendor");
      payload.append("rowIndex", vendor.rowIndex);

      await fetch(SCRIPT_URL, { method: "POST", body: payload, mode: "no-cors" });
      
      setVendors((prev) => prev.filter((v) => v.id !== vendor.id));
      sessionStorage.removeItem("vendor-rate-tracking:vendors");
    } catch (err) {
      console.error(err);
      alert("Failed to delete vendor");
    } finally {
      setDeletingId(null);
    }
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitStatus(null);
    
    try {
      // Maps to the exact column order in the Google Sheet:
      // Party Name, State Name, Billing address, Gst Number, Contact Person, Whatsapp Number, Products They Sell, Last Purchase Date, Payment Term, Credit Litmit, ID
      const rowDataArray = [
        formData["Party Name"] || "",
        formData["State Name"] || "",
        formData["Billing address"] || "",
        formData["Gst Number"] || "",
        formData["Contact Person"] || "",
        formData["Whatsapp Number Contact Person"] || "",
        formData["Products They Sell"] || "",
        formData["Last Purchase Date"] || "",
        formData["Payment Term"] || "",
        formData["Credit Litmit"] || "",
        formData["ID"] || new Date().getTime().toString()
      ];

      const formPayload = new FormData();
      formPayload.append("action", editingVendor ? "update" : "insert");
      formPayload.append("sheetName", "Vendor");
      formPayload.append("rowData", JSON.stringify(rowDataArray));
      if (editingVendor) {
        formPayload.append("rowIndex", editingVendor.rowIndex);
      }

      await fetch(SCRIPT_URL, {
        method: "POST",
        body: formPayload,
        mode: "no-cors" // Prevent CORS preflight errors while submitting FormData
      });

      setSubmitStatus("success");
      // Reset form
      setFormData({
        "Party Name": "", "State Name": "", "Billing address": "", "Gst Number": "",
        "Contact Person": "", "Whatsapp Number Contact Person": "", "Products They Sell": "",
        "Last Purchase Date": "", "Payment Term": "", "Credit Litmit": "", "ID": ""
      });

      // Optionally refresh vendor list locally to remove stale cache
      sessionStorage.removeItem("vendor-rate-tracking:vendors");
      setTimeout(() => {
        setIsAddModalOpen(false);
        setSubmitStatus(null);
        fetchVendors();
      }, 1500);

    } catch (err) {
      console.error(err);
      setSubmitStatus("error");
    } finally {
      setIsSubmitting(false);
    }
  };


  if (loading && vendors.length === 0) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
        <Loader2 className="h-10 w-10 animate-spin text-sky-600 mb-4" />
        <span className="text-sm font-bold uppercase tracking-widest text-slate-500">
          Loading Directory
        </span>
      </div>
    );
  }

  if (error && vendors.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f7f9] px-4">
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="w-full max-w-md rounded-[2rem] border border-red-100 bg-white p-10 text-center shadow-xl">
          <h2 className="text-2xl font-black tracking-tight text-slate-900">Load Failed</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-500">{error}</p>
          <button onClick={() => window.location.reload()} className="mt-8 w-full rounded-2xl bg-slate-900 py-4 text-sm font-semibold text-white transition hover:bg-slate-800 hover:-translate-y-1">
            Reinitialize System
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <motion.div initial="hidden" animate="visible" variants={staggerContainer} className="min-h-screen relative bg-[#f4f7f9] px-2 py-3 sm:px-4 overflow-hidden">
      <div className="w-full space-y-4">
        
        {/* Dynamic Header Section */}
        <motion.section variants={fadeInUp} className="relative overflow-hidden rounded-2xl bg-[linear-gradient(135deg,#020617,#0f172a_30%,#0e7490_100%)] text-white shadow-xl shadow-sky-900/10">
           {/* Animated Orbs Background */}
           <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <motion.div animate={{ rotate: 360 }} transition={{ duration: 150, repeat: Infinity, ease: "linear" }} className="absolute -right-[10%] -top-[40%] h-[800px] w-[800px] rounded-full bg-[radial-gradient(circle_at_center,rgba(6,182,212,0.15)_0%,transparent_60%)]" />
            <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:3rem_3rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)]" />
          </div>

          <div className="relative z-10 grid gap-4 p-4 sm:p-5 lg:grid-cols-[1.5fr_0.5fr] lg:items-center">
            {/* Title & Stats */}
            <div className="space-y-3">
              <div className="space-y-1.5">
                <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 }} className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-400/10 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-sky-200 backdrop-blur-sm">
                  <UserRound className="h-3 w-3" /> Global Directory
                </motion.div>
                <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-white via-sky-100 to-cyan-200">
                  Vendor Search
                </h1>
                <p className="max-w-2xl text-sky-100/80 text-xs sm:text-sm leading-relaxed font-light">
                  Instantly locate vendor records using smart queries. Connect, verify, and monitor the complete supply chain network.
                </p>
              </div>

              {/* Stats Grid (Mobile Responsive) */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  { label: "Providers", val: metrics.totalVendors },
                  { label: "Matches", val: metrics.matchingResults },
                  { label: "States", val: metrics.statesCovered },
                  { label: "Products", val: metrics.productsCovered },
                ].map((stat, i) => (
                  <motion.div key={stat.label} custom={i} variants={fadeInUp} className="group flex flex-col justify-center rounded-xl border border-white/10 bg-white/5 px-3 py-2 backdrop-blur-sm transition-all hover:bg-white/10 hover:-translate-y-0.5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-cyan-200/80">{stat.label}</p>
                    <p className="mt-0.5 text-lg sm:text-2xl font-black tabular-nums">{stat.val}</p>
                  </motion.div>
                ))}
              </div>
            </div>

            {/* Quick Insights / Add New Vendor Panel */}
            <div className="flex flex-col gap-2.5 justify-between h-full">
               <motion.button 
                  whileHover={{ scale: 1.02 }} 
                  whileTap={{ scale: 0.98 }}
                  onClick={handleCreateNew}
                  className="group relative flex w-full justify-center md:justify-between items-center rounded-xl bg-gradient-to-br from-cyan-400 to-sky-600 p-3.5 shadow-lg shadow-cyan-900/40 transition-all hover:shadow-cyan-900/60"
                >
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-white/20 p-2 backdrop-blur-md">
                      <Plus className="h-4 w-4 sm:h-5 sm:w-5 text-white" />
                    </div>
                    <div className="text-left">
                      <p className="text-sm sm:text-base font-black tracking-wide text-white">Add Vendor</p>
                      <p className="text-[11px] font-semibold text-cyan-50">Onboard to master sheet</p>
                    </div>
                  </div>
              </motion.button>

              <div className="rounded-xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-md hidden sm:block">
                <p className="text-[10px] font-bold uppercase tracking-widest text-cyan-400">Insight Radar</p>
                <p className="mt-1.5 text-xs leading-relaxed text-sky-100/80">
                  Your search filters are currently targeting <span className="font-bold text-white">{filteredVendors.length}</span> verified profiles. Dropdowns actively reflect the live dataset available in the network.
                </p>
              </div>
            </div>
          </div>
        </motion.section>

        {/* Mobile Filters Toggle Button */}
        <div className="sm:hidden -mb-2">
           <button 
             onClick={() => setMobileFiltersOpen((prev) => !prev)}
             className="flex w-full items-center justify-between rounded-xl bg-white p-3 shadow-sm border border-slate-200"
            >
              <div className="flex items-center gap-2">
                <Search className="h-4 w-4 text-slate-500" />
                <span className="font-bold text-sm text-slate-800">Search & Filter</span>
              </div>
              <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform ${mobileFiltersOpen ? 'rotate-180' : ''}`} />
           </button>
        </div>

        <motion.div variants={staggerContainer} className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_0.6fr] xl:grid-cols-[1fr_320px]">
          
          {/* Main Content List */}
          <motion.div variants={fadeInUp} className="flex flex-col gap-4">
            
            {/* Intelligent Filter Bar (Visible natively on LG, conditionally on Mobile) */}
            <AnimatePresence>
              {(mobileFiltersOpen || window.innerWidth >= 640) && (
                <motion.div 
                  initial={{ opacity: 0, height: 0, y: -20 }}
                  animate={{ opacity: 1, height: "auto", y: 0 }}
                  exit={{ opacity: 0, height: 0, y: -20 }}
                  className="relative z-30 rounded-2xl border border-slate-200 bg-white p-3 shadow-md shadow-slate-200/50 backdrop-blur-xl"
                >
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="relative">
                      <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                        <Search className="h-4 w-4 text-slate-400" />
                      </div>
                      <input
                        type="text"
                        value={partyFilter}
                        onChange={(e) => setPartyFilter(e.target.value)}
                        placeholder="Search party, focus, or region..."
                        className="h-10 sm:h-11 w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-4 text-sm font-semibold text-slate-800 outline-none transition-all placeholder:text-slate-400 placeholder:font-medium focus:bg-white focus:border-sky-400 focus:ring-4 focus:ring-sky-500/10"
                      />
                    </div>

                    <div className="relative">
                      <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                        <MapPin className="h-4 w-4 text-slate-400" />
                      </div>
                      <select
                        value={stateFilter}
                        onChange={(e) => setStateFilter(e.target.value)}
                        className="h-10 sm:h-11 w-full appearance-none rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-9 text-sm font-semibold text-slate-800 outline-none transition-all focus:bg-white focus:border-sky-400 focus:ring-4 focus:ring-sky-500/10 cursor-pointer"
                        aria-label="Filter by state"
                      >
                        <option value="">All States</option>
                        {areaOptions.map((state) => (
                          <option key={state} value={state}>
                            {state}
                          </option>
                        ))}
                      </select>
                      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      </div>
                    </div>
                    
                    <div className="flex gap-2">
                      <div ref={commodityDropdownRef} className="relative flex-1">
                        <div className="relative">
                          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                            <Package className="h-4 w-4 text-slate-400" />
                          </div>
                          <input
                            type="text"
                            value={productFilter}
                            onFocus={() => setProductDropdownOpen(true)}
                            onChange={(e) => {
                              setProductFilter(e.target.value);
                              setProductDropdownOpen(true);
                            }}
                            placeholder="All Products (search or select)..."
                            className="h-10 sm:h-11 w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-9 text-sm font-semibold text-slate-800 outline-none transition-all placeholder:text-slate-400 placeholder:font-medium focus:bg-white focus:border-sky-400 focus:ring-4 focus:ring-sky-500/10"
                          />
                          <button
                            type="button"
                            onClick={() => setProductDropdownOpen((prev) => !prev)}
                            className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-700"
                            aria-label="Toggle products dropdown"
                          >
                            <ChevronDown
                              className={`h-4 w-4 transition-transform ${
                                productDropdownOpen ? "rotate-180" : ""
                              }`}
                            />
                          </button>
                        </div>

                        {productDropdownOpen && (
                          <div className="absolute left-0 right-0 z-50 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
                            <button
                              type="button"
                              onClick={() => {
                                setProductFilter("");
                                setProductDropdownOpen(false);
                              }}
                              className={`w-full px-3.5 py-2 text-left text-sm font-semibold transition hover:bg-sky-50 ${
                                !productFilter
                                  ? "bg-sky-50 text-sky-700"
                                  : "text-slate-700"
                              }`}
                            >
                              All Products
                            </button>
                            {filteredProductOptions.length === 0 ? (
                              <div className="px-3.5 py-2 text-xs font-medium text-slate-500">
                                No matching products — filtering vendors by "{productFilter}"
                              </div>
                            ) : (
                              filteredProductOptions.map((product) => (
                                <button
                                  type="button"
                                  key={product}
                                  onClick={() => {
                                    setProductFilter(product);
                                    setProductDropdownOpen(false);
                                  }}
                                  className={`w-full px-3.5 py-2 text-left text-sm transition hover:bg-sky-50 ${
                                    productFilter.toLowerCase() ===
                                    product.toLowerCase()
                                      ? "bg-sky-600 font-semibold text-white hover:bg-sky-600"
                                      : "text-slate-800"
                                  }`}
                                >
                                  {product}
                                </button>
                              ))
                            )}
                          </div>
                        )}
                      </div>

                      {(partyFilter || stateFilter || productFilter) && (
                        <button
                          onClick={clearFilters}
                          className="flex h-10 sm:h-11 w-10 sm:w-11 items-center justify-center rounded-xl bg-rose-50 text-rose-500 transition-colors hover:bg-rose-100 shrink-0"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Vendor List */}
            <div className={filteredVendors.length === 0 ? "space-y-3" : "grid grid-cols-1 xl:grid-cols-2 gap-3"}>
              <AnimatePresence>
                {filteredVendors.length === 0 ? (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white/50 px-6 py-14 text-center">
                    <Search className="h-10 w-10 text-slate-300 mb-3" />
                    <p className="text-base font-bold text-slate-900">Zero Matches Found</p>
                    <p className="text-xs font-medium text-slate-500 mt-1.5 max-w-sm">No vendors match your specific combination of filters. Try reducing the restrictions.</p>
                  </motion.div>
                ) : (
                  filteredVendors.map((vendor, position) => (
                    <motion.article
                      key={vendor.id}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: position > 10 ? 0 : position * 0.03 }}
                      className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:border-sky-400 hover:shadow-md hover:shadow-sky-100 hover:-translate-y-0.5"
                    >
                      {/* Action Overlays */}
                      <div className="absolute top-2.5 right-2.5 z-20 flex items-center justify-end gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => handleEdit(vendor)} className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-emerald-600 shadow border border-slate-200 transition-transform hover:scale-110">
                           <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => handleDelete(vendor)} disabled={deletingId === vendor.id} className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-rose-600 shadow border border-slate-200 transition-transform hover:scale-110 disabled:opacity-50">
                           {deletingId === vendor.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                        </button>
                      </div>

                      <div className="relative z-10 space-y-2.5">
                        {/* Primary Info */}
                        <div className="flex items-start gap-2.5 pr-16">
                          <div className="flex items-center justify-center h-9 w-9 rounded-xl bg-gradient-to-br from-slate-800 to-slate-950 text-white shadow-sm shrink-0">
                              <Building2 className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                              <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight truncate">{vendor.partyName || "Unnamed Vendor"}</h3>
                              <div className="mt-1 flex flex-wrap gap-1.5">
                                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                                  <MapPin className="h-2.5 w-2.5" /> {vendor.stateName || "Location TBA"}
                                </span>
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                                  <UserRound className="h-2.5 w-2.5" /> {vendor.contactPerson || "Contact TBA"}
                                </span>
                              </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3 text-xs">
                          <a href={vendor.whatsappNumber ? `tel:${vendor.whatsappNumber}` : undefined} className="flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 transition-colors hover:bg-slate-100 cursor-pointer">
                            <Phone className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                            <span className="font-semibold text-slate-700 truncate">{vendor.whatsappNumber || "No Phone"}</span>
                          </a>
                          <div className="flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5">
                            <ShieldCheck className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                            <span className="font-semibold text-slate-700 truncate">{vendor.gstNumber || "No GST ID"}</span>
                          </div>
                          <div className="flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5">
                            <BadgeIndianRupee className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                            <span className="font-semibold text-slate-700 truncate">{formatPurchaseDate(vendor.lastPurchaseDate)}</span>
                          </div>
                        </div>

                        {vendor.billingAddress && (
                          <p className="text-[11px] font-medium text-slate-500 pl-2 border-l-2 border-slate-200 line-clamp-1">
                            {vendor.billingAddress}
                          </p>
                        )}

                        {/* Product Tags */}
                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                            {getProductTags(vendor.productsTheySell).length > 0 ? (
                              getProductTags(vendor.productsTheySell).map((product) => (
                                <span key={`${vendor.id}-${product}`} className="rounded-md border border-sky-100 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                                  {product}
                                </span>
                              ))
                            ) : (
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">Unspecified</span>
                            )}
                        </div>
                      </div>
                    </motion.article>
                  ))
                )}
              </AnimatePresence>
            </div>
          </motion.div>

          {/* Compact View + AI Vendor Suggestor Side Panel */}
          <motion.div variants={fadeInUp} className="flex flex-col gap-3 h-max sm:sticky sm:top-20">
            {/* AI New Vendor Finder Card (Gemini / OpenAI) */}
            <div className="rounded-2xl border border-sky-200 bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950 p-4 text-white shadow-lg">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <div className="rounded-lg bg-sky-500/20 p-1.5 text-sky-300">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-sky-300">
                      AI New Vendor Finder
                    </p>
                    <h2 className="text-sm font-black tracking-tight text-white">
                      Gemini / ChatGPT Search
                    </h2>
                  </div>
                </div>
                <div className="flex items-center gap-1 rounded-lg bg-white/10 p-0.5 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setAiProvider("gemini");
                      setAiSearchError("");
                    }}
                    className={`rounded-md px-2 py-1 transition ${
                      aiProvider === "gemini"
                        ? "bg-sky-500 text-white"
                        : "text-sky-200 hover:text-white"
                    }`}
                  >
                    Gemini
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAiProvider("openai");
                      setAiSearchError("");
                    }}
                    className={`rounded-md px-2 py-1 transition ${
                      aiProvider === "openai"
                        ? "bg-emerald-500 text-white"
                        : "text-sky-200 hover:text-white"
                    }`}
                  >
                    OpenAI
                  </button>
                </div>
              </div>

              <div className="mt-3 space-y-2">
                <input
                  type="text"
                  list="ai-area-options"
                  value={areaFilter}
                  onChange={(e) => setAreaFilter(e.target.value)}
                  placeholder="Area / City / State (e.g. Gujarat, Raipur)..."
                  className="h-9 w-full rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-medium text-white outline-none placeholder:text-sky-200/60 focus:border-sky-400 focus:bg-white/15"
                />
                <datalist id="ai-area-options">
                  {areaOptions.map((area) => (
                    <option key={area} value={area} />
                  ))}
                </datalist>

                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-200/80">
                    <Globe className="h-3 w-3 text-cyan-300" />
                    {productFilter.trim()
                      ? `${productFilter.trim()} • ${areaFilter.trim() || stateFilter.trim() || partyFilter.trim() || "India"}`
                      : "Searches outside database"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowKeyInput((prev) => !prev)}
                    className="text-[10px] font-semibold text-sky-200 underline hover:text-white"
                  >
                    {(aiProvider === "openai" ? openaiKey : geminiKey)
                      ? "Change API Key"
                      : `Set ${aiProvider === "openai" ? "OpenAI" : "Gemini"} Key`}
                  </button>
                </div>

                {showKeyInput && (
                  <input
                    type="password"
                    value={aiProvider === "openai" ? openaiKey : geminiKey}
                    onChange={(e) =>
                      aiProvider === "openai"
                        ? setOpenaiKey(e.target.value)
                        : setGeminiKey(e.target.value)
                    }
                    placeholder={
                      aiProvider === "openai"
                        ? "Paste OpenAI API Key (sk-...)..."
                        : "Paste Gemini API Key (AIza...)..."
                    }
                    className="h-8 w-full rounded-lg border border-white/20 bg-white/10 px-2.5 text-xs text-white outline-none placeholder:text-sky-200/50"
                  />
                )}
              </div>

              {!productFilter.trim() ? (
                <p className="mt-3 text-xs leading-relaxed text-sky-100/80">
                  <strong>All Products</strong> me koi product select ya type karein — phir AI button se <strong>{aiProvider === "openai" ? "ChatGPT" : "Gemini"}</strong> ke through naye vendors (naam + number) search karein.
                </p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  <button
                    type="button"
                    onClick={handleFindNewVendors}
                    disabled={aiSearching}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-3 py-2 text-xs font-bold text-white shadow transition hover:from-cyan-400 hover:to-sky-400 disabled:opacity-60"
                  >
                    {aiSearching ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Searching via {aiProvider === "openai" ? "OpenAI" : "Gemini"}…
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        Find New Vendors ({aiProvider === "openai" ? "ChatGPT" : "Gemini"})
                      </>
                    )}
                  </button>

                  {aiSearchError && (
                    <p className="text-[11px] text-amber-300">{aiSearchError}</p>
                  )}

                  {aiNewVendors.length > 0 && (
                    <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                      {aiNewVendors.map((nv, idx) => (
                        <div
                          key={`new-v-${idx}`}
                          className="rounded-xl border border-cyan-400/30 bg-cyan-950/50 p-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-bold text-white truncate">
                              {nv.name}
                            </p>
                            <button
                              type="button"
                              onClick={() => handleAddSuggestedVendor(nv)}
                              className="rounded-md bg-cyan-500 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-cyan-400 shrink-0"
                            >
                              + Add
                            </button>
                          </div>
                          <p className="mt-0.5 text-[11px] text-cyan-100/80 truncate">
                            {nv.location || areaFilter || stateFilter || "India"}
                            {nv.contactPerson ? ` • ${nv.contactPerson}` : ""}
                          </p>
                          {nv.phone && (
                            <a
                              href={`tel:${nv.phone}`}
                              className="mt-1 inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-emerald-400"
                            >
                              <Phone className="h-2.5 w-2.5" />
                              {nv.phone}
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Quick 1-Click Web Search Links */}
                  <div className="grid grid-cols-2 gap-1.5 border-t border-white/15 pt-2.5">
                    {[
                      {
                        label: "Google",
                        url: `https://www.google.com/search?q=${encodeURIComponent(
                          `${productFilter} supplier dealer in ${areaFilter || stateFilter || partyFilter || "India"} contact number`
                        )}`,
                      },
                      {
                        label: "IndiaMART",
                        url: `https://dir.indiamart.com/search.mp?ss=${encodeURIComponent(
                          `${productFilter} ${areaFilter || stateFilter || partyFilter || ""}`.trim()
                        )}`,
                      },
                      {
                        label: "Justdial",
                        url: `https://www.justdial.com/${encodeURIComponent(
                          (areaFilter || stateFilter || partyFilter || "India").trim()
                        )}/${encodeURIComponent(productFilter.trim())}`,
                      },
                      {
                        label: "TradeIndia",
                        url: `https://www.tradeindia.com/search.html?keyword=${encodeURIComponent(
                          `${productFilter} ${areaFilter || stateFilter || partyFilter || ""}`.trim()
                        )}`,
                      },
                    ].map((site) => (
                      <a
                        key={site.label}
                        href={site.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2 py-1.5 text-[11px] font-semibold text-sky-100 hover:bg-white/20 transition"
                      >
                        {site.label}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="hidden sm:flex flex-col gap-3 rounded-2xl border border-white/60 bg-white p-4 shadow-lg shadow-slate-200/40">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.25em] text-violet-500">Compact List</p>
                <h2 className="mt-1 text-xl font-black tracking-tight text-slate-900">Directory Overview</h2>
              </div>
            </div>

            <div className="space-y-3 overflow-y-auto pr-2 max-h-[600px] custom-scroll">
              {filteredVendors.slice(0, 15).map((vendor) => (
                <div key={`${vendor.id}-compact`} className="group rounded-[1.25rem] border border-slate-100 bg-slate-50 p-4 transition-colors hover:bg-slate-100/70">
                  <div className="flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2 text-sm font-black text-slate-900">
                      <span className="line-clamp-1 group-hover:text-violet-700 transition-colors">{vendor.partyName || "Unnamed Vendor"}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-500 truncate max-w-[140px]">{vendor.productsTheySell || "..."}</span>
                        <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600 shadow-sm shrink-0">
                          {vendor.stateName || "N/A"}
                        </span>
                    </div>
                  </div>
                </div>
              ))}
              {filteredVendors.length > 15 && (
                <div className="pt-2 text-center text-xs font-bold text-slate-400">
                  + {filteredVendors.length - 15} more hidden
                </div>
              )}
            </div>
            </div>
          </motion.div>
        </motion.div>
      </div>

      {/* Add Vendor Slide-in Modal */}
      <AnimatePresence>
        {isAddModalOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => !isSubmitting && setIsAddModalOpen(false)}
              className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div 
              variants={slideInRight}
              initial="hidden" animate="visible" exit="exit"
              className="fixed inset-y-0 right-0 z-50 w-full max-w-xl bg-white shadow-2xl flex flex-col"
            >
              <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
                <div>
                  <h2 className="text-xl font-black text-slate-900">{editingVendor ? "Edit Vendor Details" : "New Vendor Onboarding"}</h2>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Sync directly to Master Sheet</p>
                </div>
                <button 
                  onClick={() => !isSubmitting && setIsAddModalOpen(false)}
                  className="rounded-full bg-slate-100 p-2 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-900 focus:outline-none"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              
              <div className="flex-1 overflow-y-auto px-6 py-6 custom-scroll">
                <form id="new-vendor-form" onSubmit={handleFormSubmit} className="space-y-5 shadow-none pb-20">
                  
                  {submitStatus === "success" && (
                    <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3 rounded-2xl bg-emerald-50 border border-emerald-200 p-4 mb-6">
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                      <p className="text-sm font-semibold text-emerald-800">Vendor securely stored to master sheet!</p>
                    </motion.div>
                  )}
                  {submitStatus === "error" && (
                     <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3 rounded-2xl bg-red-50 border border-red-200 p-4 mb-6">
                      <AlertCircle className="h-5 w-5 text-red-600" />
                      <p className="text-sm font-semibold text-red-800">Failed to store vendor. Please try again or verify endpoint.</p>
                    </motion.div>
                  )}

                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-700">Party Name *</label>
                      <input required name="Party Name" value={formData["Party Name"]} onChange={handleFormChange} className="w-full rounded-xl border-2 border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 placeholder:text-slate-500 transition-colors focus:border-cyan-600 focus:outline-none focus:ring-4 focus:ring-cyan-500/15" placeholder="E.g., Global Traders" />
                    </div>
                    <div>
                      <label className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-700">State Name</label>
                      <input name="State Name" value={formData["State Name"]} onChange={handleFormChange} className="w-full rounded-xl border-2 border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 placeholder:text-slate-500 transition-colors focus:border-cyan-600 focus:outline-none focus:ring-4 focus:ring-cyan-500/15" placeholder="E.g., Maharashtra" />
                    </div>
                    <div>
                      <label className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-700">GST Number</label>
                      <input name="Gst Number" value={formData["Gst Number"]} onChange={handleFormChange} className="w-full rounded-xl border-2 border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 placeholder:text-slate-500 transition-colors focus:border-cyan-600 focus:outline-none focus:ring-4 focus:ring-cyan-500/15" placeholder="27XXXX..." />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-700">Billing Address</label>
                      <textarea name="Billing address" value={formData["Billing address"]} onChange={handleFormChange} rows={2} className="w-full rounded-xl border-2 border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 placeholder:text-slate-500 transition-colors focus:border-cyan-600 focus:outline-none focus:ring-4 focus:ring-cyan-500/15" placeholder="Full registered address" />
                    </div>
                    <div>
                      <label className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-700">Contact Person</label>
                      <input name="Contact Person" value={formData["Contact Person"]} onChange={handleFormChange} className="w-full rounded-xl border-2 border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 placeholder:text-slate-500 transition-colors focus:border-cyan-600 focus:outline-none focus:ring-4 focus:ring-cyan-500/15" placeholder="Primary contact name" />
                    </div>
                    <div>
                      <label className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-700">Whatsapp Number</label>
                      <input name="Whatsapp Number Contact Person" value={formData["Whatsapp Number Contact Person"]} onChange={handleFormChange} type="tel" className="w-full rounded-xl border-2 border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 placeholder:text-slate-500 transition-colors focus:border-cyan-600 focus:outline-none focus:ring-4 focus:ring-cyan-500/15" placeholder="10-digit number" />
                    </div>
                    <div ref={formProductRef} className="sm:col-span-2 relative">
                      <label className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-700">
                        Products They Sell
                      </label>

                      {selectedFormProducts.length > 0 && (
                        <div className="mb-2 flex flex-wrap gap-1.5">
                          {selectedFormProducts.map((prod) => (
                            <span
                              key={prod}
                              className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-2.5 py-1 text-xs font-bold text-white shadow-sm"
                            >
                              {prod}
                              <button
                                type="button"
                                onClick={() => toggleFormProduct(prod)}
                                className="text-cyan-100 hover:text-white"
                                aria-label={`Remove ${prod}`}
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="relative">
                        <input
                          type="text"
                          value={formProductSearch}
                          onFocus={() => setFormProductOpen(true)}
                          onChange={(e) => {
                            setFormProductSearch(e.target.value);
                            setFormProductOpen(true);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && formProductSearch.trim()) {
                              e.preventDefault();
                              handleAddMasterProduct(formProductSearch.trim());
                            }
                          }}
                          placeholder="Select or search products (stored as MHO/MTO)..."
                          className="w-full rounded-xl border-2 border-slate-300 bg-white px-4 py-3 pr-10 text-sm font-semibold text-slate-900 placeholder:text-slate-500 transition-colors focus:border-cyan-600 focus:outline-none focus:ring-4 focus:ring-cyan-500/15"
                        />
                        <button
                          type="button"
                          onClick={() => setFormProductOpen((prev) => !prev)}
                          className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-600 hover:text-slate-900"
                          aria-label="Toggle product master dropdown"
                        >
                          <ChevronDown
                            className={`h-4 w-4 transition-transform ${
                              formProductOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                      </div>

                      {formProductOpen && (
                        <div className="absolute left-0 right-0 z-30 mt-1.5 max-h-56 overflow-y-auto rounded-xl border-2 border-slate-300 bg-white p-2.5 shadow-2xl">
                          {formProductOptions.length === 0 ? (
                            <div className="px-2 py-1.5 text-xs font-semibold text-slate-600">
                              No matching products in Product Master.
                            </div>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {formProductOptions.map((prod) => {
                                const isSelected = selectedFormProducts.some(
                                  (p) => p.toLowerCase() === prod.toLowerCase()
                                );
                                return (
                                  <button
                                    type="button"
                                    key={prod}
                                    onClick={() => toggleFormProduct(prod)}
                                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                                      isSelected
                                        ? "border-cyan-600 bg-cyan-600 text-white shadow-sm"
                                        : "border-slate-300 bg-slate-50 text-slate-800 hover:border-cyan-500 hover:bg-cyan-50"
                                    }`}
                                  >
                                    <span>{prod}</span>
                                    {isSelected && (
                                      <CheckCircle2 className="h-3.5 w-3.5 text-white shrink-0" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {formProductSearch.trim() &&
                            !masterProducts.some(
                              (p) =>
                                p.toLowerCase() ===
                                formProductSearch.trim().toLowerCase()
                            ) && (
                              <button
                                type="button"
                                disabled={addingProduct}
                                onClick={() =>
                                  handleAddMasterProduct(formProductSearch.trim())
                                }
                                className="mt-2 flex w-full items-center gap-2 rounded-lg border border-cyan-300 bg-cyan-50 px-3 py-2 text-left text-xs font-bold text-cyan-800 hover:bg-cyan-100 disabled:opacity-60"
                              >
                                {addingProduct ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Plus className="h-3.5 w-3.5" />
                                )}
                                {addingProduct
                                  ? "Saving to Product Master..."
                                  : `Add "${formProductSearch.trim()}" to Product Master`}
                              </button>
                            )}
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-700">Payment Term</label>
                      <input name="Payment Term" value={formData["Payment Term"]} onChange={handleFormChange} className="w-full rounded-xl border-2 border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 placeholder:text-slate-500 transition-colors focus:border-cyan-600 focus:outline-none focus:ring-4 focus:ring-cyan-500/15" placeholder="E.g., Advance, 15 days" />
                    </div>
                    <div>
                      <label className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-700">Credit Limit</label>
                      <input name="Credit Litmit" value={formData["Credit Litmit"]} onChange={handleFormChange} type="number" className="w-full rounded-xl border-2 border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 placeholder:text-slate-500 transition-colors focus:border-cyan-600 focus:outline-none focus:ring-4 focus:ring-cyan-500/15" placeholder="Amount if applicable" />
                    </div>
                  </div>
                </form>
              </div>

              <div className="border-t border-slate-100 bg-slate-50 px-6 py-5 shrink-0 box-border">
                <button
                  type="submit"
                  form="new-vendor-form"
                  disabled={isSubmitting}
                  className="w-full flex items-center justify-center gap-2 rounded-[1.25rem] bg-gradient-to-r from-sky-500 to-cyan-500 py-4 text-sm font-black text-white shadow-lg shadow-sky-500/30 transition-transform active:scale-95 disabled:opacity-70 disabled:active:scale-100"
                >
                  {isSubmitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Save className="h-5 w-5" />}
                  {isSubmitting ? "Syncing..." : (editingVendor ? "Update Vendor Data" : "Save Vendor to Sheet")}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

    </motion.div>
  );
};

export default VendorSearch;
