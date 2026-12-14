import { useEffect, useMemo, useState } from "react";
import {
  Building2,
  CalendarDays,
  ExternalLink,
  FileText,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  Plus,
  RefreshCw,
  Search,
  User,
  X,
} from "lucide-react";

const SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbyn7g_Mt7zSTjTmukJhpKWokUCZNFb0l6g-bwd5jgUZLpbTBq-f4LviMjBBQlM85XeX/exec";

const RATE_ENQUIRY_FORM_URL =
  "https://script.google.com/a/macros/piramalpetroleum.com/s/AKfycbzTMIMVlMZUAmAj_qso-7Nv6OeGJnzrDE1WLNzIvtZR7xqBD48vQ9L_hC7kzbfU2JScBw/exec";

const RATE_ENQUIRY_SHEET_URL =
  "https://docs.google.com/spreadsheets/d/1ieaFgQTB_8MDm_THZxwSdsOlzXCqX3jHHM0n0b761gc/edit?gid=651893996#gid=651893996";

// Rate Enquiry columns: Timestamp | EN-Enquiry No. | Name | Company Name | Location | Distance From | Distance To | Contact No. | Address | Email ID | Source | Customer Type | Product Required | Application
const RATE_ENQUIRY_COLUMNS = [
  "timestamp",
  "enquiryNo",
  "name",
  "companyName",
  "location",
  "distanceFrom",
  "distanceTo",
  "contactNo",
  "address",
  "email",
  "source",
  "customerType",
  "productRequired",
  "application",
];

const normalizeRateEnquiries = (rows) => {
  const headerIdx = rows.findIndex((row) =>
    Array.isArray(row) &&
    row.some((cell) => {
      const text = String(cell ?? "").toLowerCase();
      return text.includes("enquiry no") || text.includes("company name");
    })
  );
  const headerRow = headerIdx >= 0 ? rows[headerIdx] : rows[0] || [];
  const orderColIdx = headerRow.findIndex((cell) => {
    const text = String(cell ?? "").trim().toLowerCase();
    return (
      text.includes("order received") ||
      text.includes("order rec") ||
      text.includes("po received") ||
      text.includes("order status") ||
      text === "order" ||
      text === "status"
    );
  });
  const dataRows = headerIdx >= 0 ? rows.slice(headerIdx + 1) : rows.slice(1);

  return dataRows
    .map((row, index) => {
      const mapped = RATE_ENQUIRY_COLUMNS.reduce((acc, key, colIdx) => {
        acc[key] = row[colIdx] ?? "";
        return acc;
      }, {});
      const orderStatus = orderColIdx >= 0 ? row[orderColIdx] ?? "" : "";
      const allFields = headerRow
        .map((header, colIdx) => ({
          label: String(header ?? "").trim(),
          value: row[colIdx] ?? "",
        }))
        .filter((f) => f.label && String(f.value).trim() !== "");
      return { id: `enq-${index}`, ...mapped, orderStatus, allFields };
    })
    .filter((item) => item.enquiryNo || item.companyName || item.name);
};

const isOrderReceived = (status) => {
  const s = String(status ?? "").trim().toLowerCase();
  if (!s || s.includes("not")) return false;
  return (
    s === "yes" ||
    s === "received" ||
    s === "recieved" ||
    s === "order received" ||
    s === "order recieved" ||
    s === "true" ||
    s === "done" ||
    s === "ok"
  );
};

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
};

const getMonthKey = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
};

const formatMonthLabel = (monthKey) => {
  const [year, month] = monthKey.split("-").map(Number);
  if (!year || !month) return monthKey;
  return new Intl.DateTimeFormat("en-IN", {
    month: "short",
    year: "numeric",
  }).format(new Date(year, month - 1, 1));
};

const RateEnquiry = () => {
  const [enquiries, setEnquiries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sheetError, setSheetError] = useState(null);
  const [search, setSearch] = useState("");
  const [orderFilter, setOrderFilter] = useState("all");
  const [monthFilter, setMonthFilter] = useState("all");
  const [selectedEnquiry, setSelectedEnquiry] = useState(null);

  const fetchEnquiries = async (forceRefresh = false) => {
    const cacheKey = "vendor-admin:rate-enquiry-data:v3";
    const cacheTTL = 5 * 60 * 1000;

    try {
      setLoading(true);
      setSheetError(null);

      if (!forceRefresh) {
        const cachedRaw = sessionStorage.getItem(cacheKey);
        if (cachedRaw) {
          try {
            const parsedCache = JSON.parse(cachedRaw);
            if (parsedCache && Date.now() - parsedCache.timestamp < cacheTTL) {
              setEnquiries(parsedCache.data);
              setLoading(false);
              return;
            }
          } catch {
            // Ignore corrupted cache
          }
        }
      }

      const sheetName = encodeURIComponent("Rate Enquiry");
      const url = `${SCRIPT_URL}?sheet=${sheetName}&t=${Date.now()}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Request failed: ${res.status}`);
      const result = await res.json();

      const data = result.data ?? result.rows ?? result.values ?? null;
      if (!Array.isArray(data)) {
        throw new Error(
          result.error || "Rate Update sheet data unavailable in Apps Script"
        );
      }

      const rows = normalizeRateEnquiries(data).reverse();
      setEnquiries(rows);

      try {
        sessionStorage.removeItem("vendor-admin:rate-enquiry-data");
        sessionStorage.removeItem("vendor-admin:rate-enquiry-data:v2");
        sessionStorage.setItem(
          cacheKey,
          JSON.stringify({ timestamp: Date.now(), data: rows })
        );
      } catch {
        // Ignore sessionStorage quota errors for large datasets
      }
    } catch (err) {
      setSheetError(err.message || "Failed to load Rate Enquiry records");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEnquiries(false);
  }, []);

  const monthFiltered = useMemo(() => {
    if (monthFilter === "all") return enquiries;
    return enquiries.filter((item) => getMonthKey(item.timestamp) === monthFilter);
  }, [monthFilter, enquiries]);

  const receivedCount = useMemo(
    () => monthFiltered.filter((item) => isOrderReceived(item.orderStatus)).length,
    [monthFiltered]
  );

  const notReceivedCount = monthFiltered.length - receivedCount;

  const monthOptions = useMemo(() => {
    const keys = new Set();
    enquiries.forEach((item) => {
      const key = getMonthKey(item.timestamp);
      if (key) keys.add(key);
    });
    return Array.from(keys).sort((a, b) => b.localeCompare(a));
  }, [enquiries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return monthFiltered.filter((item) => {
      if (orderFilter === "received" && !isOrderReceived(item.orderStatus)) {
        return false;
      }
      if (orderFilter === "not_received" && isOrderReceived(item.orderStatus)) {
        return false;
      }
      if (!q) return true;
      return [
        item.enquiryNo,
        item.name,
        item.companyName,
        item.location,
        item.contactNo,
        item.address,
        item.productRequired,
        item.email,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [search, orderFilter, monthFiltered]);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_#bfdbfe,_#eff6ff_25%,_#f8fafc_55%,_#e0f2fe_100%)] px-2 py-3 sm:px-4">
      <div className="w-full space-y-3">
        {/* Hero Header */}
        <section className="overflow-hidden rounded-2xl bg-[linear-gradient(135deg,#020617,#1e3a8a_40%,#1d4ed8_100%)] text-white shadow-[0_20px_50px_-30px_rgba(29,78,216,0.7)]">
          <div className="grid gap-3 px-4 py-3 sm:px-5 sm:py-4 lg:grid-cols-[1.5fr_0.5fr] lg:items-center">
            {/* Left: Title + Stats */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-blue-300">
                  Rate Enquiry
                </p>
                <h1 className="text-lg sm:text-2xl font-bold tracking-tight">
                  Rate Enquiry Center
                </h1>
                <p className="text-xs text-blue-100">
                  Submit new rate enquiries and track Rate Enquiry records.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-white/10 bg-white/10 px-3 py-2">
                  <p className="text-[10px] uppercase tracking-[0.15em] text-blue-200">
                    Total Enquiries
                  </p>
                  <p className="mt-0.5 text-lg sm:text-xl font-bold">
                    {monthFiltered.length}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/10 px-3 py-2">
                  <p className="text-[10px] uppercase tracking-[0.15em] text-blue-200">
                    Filtered
                  </p>
                  <p className="mt-0.5 text-lg sm:text-xl font-bold">
                    {filtered.length}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/10 px-3 py-2">
                  <p className="text-[10px] uppercase tracking-[0.15em] text-blue-200">
                    With Contact
                  </p>
                  <p className="mt-0.5 text-lg sm:text-xl font-bold">
                    {
                      monthFiltered.filter(
                        (e) => e.contactNo && String(e.contactNo).trim() !== "NA"
                      ).length
                    }
                  </p>
                </div>
              </div>
            </div>

            {/* Right: New Rate Enquiry Button + Search */}
            <div className="flex flex-col gap-2.5 rounded-2xl border border-white/10 bg-white/10 p-3 backdrop-blur-sm">
              <button
                onClick={() => window.open(RATE_ENQUIRY_FORM_URL, "_blank")}
                className="group flex items-center gap-2.5 rounded-xl bg-white px-3.5 py-2.5 text-left text-blue-900 shadow-md transition hover:-translate-y-0.5 hover:shadow-lg"
              >
                <div className="rounded-lg bg-blue-600 p-1.5 text-white">
                  <Plus className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-bold text-xs sm:text-sm">New Rate Enquiry</p>
                  <p className="text-[11px] text-slate-500">
                    Open Rate Enquiry form in new tab
                  </p>
                </div>
                <ExternalLink className="ml-auto h-3.5 w-3.5 text-slate-400 group-hover:text-blue-600 transition" />
              </button>

              <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2">
                <Search className="h-3.5 w-3.5 text-blue-200 shrink-0" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search enquiry no, company, location…"
                  className="w-full bg-transparent text-xs sm:text-sm text-white outline-none placeholder:text-blue-300"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Records Section */}
        <section className="rounded-2xl border border-white/80 bg-white/95 p-3 sm:p-4 shadow-[0_20px_40px_-30px_rgba(15,23,42,0.5)] backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div className="flex items-baseline gap-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-blue-600">
                Records
              </p>
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900">
                Rate Enquiry List
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-400 focus:bg-white cursor-pointer"
                aria-label="Filter by month"
              >
                <option value="all">All Months</option>
                {monthOptions.map((key) => (
                  <option key={key} value={key}>
                    {formatMonthLabel(key)}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 rounded-2xl bg-slate-100 p-1">
                <button
                  onClick={() => setOrderFilter("all")}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    orderFilter === "all"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  All ({monthFiltered.length})
                </button>
                <button
                  onClick={() => setOrderFilter("received")}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    orderFilter === "received"
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Order Received ({receivedCount})
                </button>
                <button
                  onClick={() => setOrderFilter("not_received")}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    orderFilter === "not_received"
                      ? "bg-rose-600 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Not Received ({notReceivedCount})
                </button>
              </div>

              <button
                onClick={() => fetchEnquiries(true)}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200 transition"
                title="Refresh data"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </button>
              <span className="rounded-2xl bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-600">
                {filtered.length} enquiries
              </span>
            </div>
          </div>

          {loading ? (
            <div className="mt-6 flex items-center justify-center gap-3 rounded-[1.5rem] border border-slate-100 bg-slate-50 p-10">
              <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
              <span className="text-sm font-semibold text-slate-700">
                Loading Rate Enquiries…
              </span>
            </div>
          ) : sheetError ? (
            <div className="mt-6 rounded-[1.5rem] border border-dashed border-amber-200 bg-amber-50/70 p-8 text-center">
              <p className="text-sm font-semibold text-amber-900">
                Rate Update sheet records abhi load nahi ho paaye ({sheetError})
              </p>
              <p className="mt-1 text-xs text-amber-700">
                Aap upar diye gaye <strong>New Rate Enquiry</strong> button se form open kar sakte hain, ya sheet ko directly dekh sakte hain.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                <button
                  onClick={() => fetchEnquiries(true)}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 transition"
                >
                  Retry
                </button>
                <a
                  href={RATE_ENQUIRY_SHEET_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition"
                >
                  Open Rate Update Sheet
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="mt-6 rounded-[1.5rem] border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
              <p className="text-sm text-slate-500">
                {enquiries.length === 0
                  ? "No rate enquiries found in the sheet."
                  : "No rate enquiries match your search."}
              </p>
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {filtered.map((item) => (
                <div
                  key={item.id}
                  onClick={() => setSelectedEnquiry(item)}
                  className="group cursor-pointer rounded-xl border border-slate-300 bg-white p-2.5 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-600 hover:shadow-md hover:shadow-blue-200/60"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-bold text-slate-950 text-xs truncate">
                      {item.enquiryNo || "—"}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9px] font-bold shrink-0 ${
                        isOrderReceived(item.orderStatus)
                          ? "bg-emerald-600 text-white"
                          : "bg-rose-600 text-white"
                      }`}
                    >
                      {isOrderReceived(item.orderStatus)
                        ? "Received"
                        : "Not Received"}
                    </span>
                  </div>

                  <p className="mt-1.5 text-xs font-bold text-slate-900 truncate">
                    {item.companyName || item.name || "—"}
                  </p>

                  <div className="mt-1 flex items-center justify-between gap-1 text-[10px] font-medium text-slate-700">
                    <span className="truncate">{item.name || "—"}</span>
                    <span className="shrink-0">{formatDate(item.timestamp)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Full Details Modal */}
      {selectedEnquiry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          onClick={() => setSelectedEnquiry(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-[1.5rem] border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-blue-950 px-2.5 py-1 text-xs font-bold text-white">
                    {selectedEnquiry.enquiryNo || "Enquiry"}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                      isOrderReceived(selectedEnquiry.orderStatus)
                        ? "bg-emerald-600 text-white"
                        : "bg-rose-600 text-white"
                    }`}
                  >
                    {isOrderReceived(selectedEnquiry.orderStatus)
                      ? "Order Received"
                      : selectedEnquiry.orderStatus
                      ? String(selectedEnquiry.orderStatus)
                      : "Not Received"}
                  </span>
                </div>
                <h3 className="mt-2 text-lg font-bold text-slate-950">
                  {selectedEnquiry.companyName || selectedEnquiry.name || "Enquiry Details"}
                </h3>
                <p className="text-xs font-medium text-slate-700">
                  {formatDate(selectedEnquiry.timestamp)}
                </p>
              </div>
              <button
                onClick={() => setSelectedEnquiry(null)}
                className="rounded-xl bg-slate-200 p-2 text-slate-700 hover:bg-slate-300 hover:text-slate-950 transition"
                aria-label="Close details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(selectedEnquiry.allFields && selectedEnquiry.allFields.length > 0
                ? selectedEnquiry.allFields
                : [
                    { label: "Name", value: selectedEnquiry.name },
                    { label: "Company Name", value: selectedEnquiry.companyName },
                    { label: "Location", value: selectedEnquiry.location },
                    { label: "Distance From", value: selectedEnquiry.distanceFrom },
                    { label: "Distance To", value: selectedEnquiry.distanceTo },
                    { label: "Contact No.", value: selectedEnquiry.contactNo },
                    { label: "Address", value: selectedEnquiry.address },
                    { label: "Email ID", value: selectedEnquiry.email },
                    { label: "Source", value: selectedEnquiry.source },
                    { label: "Customer Type", value: selectedEnquiry.customerType },
                    { label: "Product Required", value: selectedEnquiry.productRequired },
                    { label: "Application", value: selectedEnquiry.application },
                  ].filter((f) => f.value)
              ).map((field, idx) => (
                <div
                  key={`${field.label}-${idx}`}
                  className="rounded-xl border border-slate-200 bg-slate-100/80 p-3"
                >
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    {field.label}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-950 break-words">
                    {field.label.toLowerCase().includes("timestamp") ||
                    field.label.toLowerCase().includes("date") ||
                    /^\d{4}-\d{2}-\d{2}T/.test(String(field.value))
                      ? formatDate(field.value)
                      : String(field.value)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RateEnquiry;
