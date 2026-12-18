export const pkr = (n) => "Rs. " + Number(n || 0).toLocaleString("en-PK", { maximumFractionDigits: 0 });
export const fdate = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "-");
export const label = (s) => String(s || "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
export const img = (u) => u || "https://placehold.co/600x600?text=No+Image";
export const STATUS_STYLE = {
  pending: "bg-yellow-100 text-yellow-800", confirmed: "bg-blue-100 text-blue-800", processing: "bg-indigo-100 text-indigo-800",
  packed: "bg-purple-100 text-purple-800", shipped: "bg-sky-100 text-sky-800", out_for_delivery: "bg-cyan-100 text-cyan-800",
  delivered: "bg-green-100 text-green-800", cancelled: "bg-red-100 text-red-800", return_requested: "bg-orange-100 text-orange-800",
  returned: "bg-orange-100 text-orange-800", refunded: "bg-gray-200 text-gray-800", approved: "bg-green-100 text-green-800",
  rejected: "bg-red-100 text-red-800", suspended: "bg-red-100 text-red-800", paid: "bg-green-100 text-green-800",
  open: "bg-yellow-100 text-yellow-800", in_progress: "bg-blue-100 text-blue-800", resolved: "bg-green-100 text-green-800",
  closed: "bg-gray-200 text-gray-800", requested: "bg-yellow-100 text-yellow-800", failed: "bg-red-100 text-red-800",
  earned: "bg-green-100 text-green-800", reversed: "bg-red-100 text-red-800", active: "bg-green-100 text-green-800", inactive: "bg-gray-200 text-gray-800",
};
