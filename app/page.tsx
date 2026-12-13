"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type ItemType = "lost" | "found";
type ItemStatus = "open" | "claimed";
type ClaimStatus = "pending" | "approved" | "rejected";

interface LostFoundItem {
  id: string;
  user_id: string | null;
  type: ItemType;
  title: string;
  category: string;
  location: string;
  item_date: string;
  description: string | null;
  contact_info: string;
  image_url: string | null;
  status: ItemStatus;
  created_at: string;
}

interface ItemClaim {
  id: string;
  item_id: string;
  claimant_id: string;
  proof_note: string;
  status: ClaimStatus;
  created_at: string;
}

const CATEGORIES = [
  "Electronics",
  "ID Card / Wallet / Keys",
  "Books & Notes",
  "Bags & Bottles",
  "Clothing & Accessories",
  "Other",
];

// Apni identification details yahan update kar sakte ho
const BUILDER_PROFILE = {
  name: "Aniket",
  role: "Student Builder",
  note: "Engineered with Next.js, TypeScript & Supabase",
  githubUrl: "https://github.com/Aniket1109",
};

export default function HomePage() {
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [items, setItems] = useState<LostFoundItem[]>([]);
  const [claims, setClaims] = useState<ItemClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Claim & Image preview modal states
  const [claimTargetItem, setClaimTargetItem] = useState<LostFoundItem | null>(null);
  const [proofNote, setProofNote] = useState("");
  const [claimSubmitting, setClaimSubmitting] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);

  // Filters
  const [filterType, setFilterType] = useState<"all" | ItemType>("all");
  const [filterStatus, setFilterStatus] = useState<"all" | ItemStatus>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedMatchTargetId, setSelectedMatchTargetId] = useState<string | null>(null);

  // Form states
  const [type, setType] = useState<ItemType>("lost");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [location, setLocation] = useState("");
 const [itemDate, setItemDate] = useState("");
  const [description, setDescription] = useState("");
  const [contactInfo, setContactInfo] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);

  async function fetchItems() {
    setLoading(true);
    setErrorMsg(null);
    const { data, error } = await supabase
      .from("items")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setErrorMsg(`Failed to load items: ${error.message}`);
    } else {
      setItems((data as LostFoundItem[]) || []);
    }
    setLoading(false);
  }

  async function fetchClaims() {
    const { data, error } = await supabase
      .from("claims")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data) {
      setClaims(data as ItemClaim[]);
    } else {
      setClaims([]);
    }
  }

  useEffect(() => {
    setItemDate((prev) => prev || new Date().toISOString().split("T")[0]);
    fetchItems();

    supabase.auth.getSession().then(({ data }) => {
      const currentUser = data.session?.user ?? null;
      setUser(currentUser);
      if (currentUser) fetchClaims();
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      if (currentUser) {
        fetchClaims();
      } else {
        setClaims([]);
        setClaimTargetItem(null);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setErrorMsg(null);
    setAuthLoading(true);

    try {
      if (authMode === "signup") {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw new Error(error.message);
        setMessage("Account created and signed in.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw new Error(error.message);
        setMessage("Signed in.");
      }
      setEmail("");
      setPassword("");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    setMessage(null);
    setErrorMsg(null);
    await supabase.auth.signOut();
    setMessage("Signed out.");
  }

  async function uploadItemImage(file: File): Promise<string | null> {
    const fileExt = file.name.split(".").pop() || "jpg";
    const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${fileExt}`;
    const filePath = `uploads/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from("item-images")
      .upload(filePath, file);

    if (uploadError) {
      throw new Error(`Image upload failed: ${uploadError.message}`);
    }

    const { data } = supabase.storage.from("item-images").getPublicUrl(filePath);
    return data.publicUrl;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setErrorMsg(null);

    if (!user) {
      setErrorMsg("Please sign in first to report an item.");
      return;
    }

    if (!title.trim() || !location.trim() || !contactInfo.trim()) {
      setErrorMsg("Please fill in Title, Location, and Contact Info.");
      return;
    }

    setSubmitting(true);
    try {
      let uploadedImageUrl: string | null = null;
      if (imageFile) {
        uploadedImageUrl = await uploadItemImage(imageFile);
      }

      const { data, error } = await supabase
        .from("items")
        .insert([
          {
            user_id: user.id,
            type,
            title: title.trim(),
            category,
            location: location.trim(),
            item_date: itemDate,
            description: description.trim() || null,
            contact_info: contactInfo.trim(),
            image_url: uploadedImageUrl,
            status: "open",
          },
        ])
        .select()
        .single();

      if (error) {
        throw new Error(error.message);
      }

      setItems((prev) => [data as LostFoundItem, ...prev]);
      setSelectedMatchTargetId((data as LostFoundItem).id);
      setMessage(
        `${type === "lost" ? "Lost" : "Found"} item published. Smart matches updated.`
      );

      setTitle("");
      setLocation("");
      setDescription("");
      setContactInfo("");
      setImageFile(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Something went wrong.";
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleClaimSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !claimTargetItem) return;

    setErrorMsg(null);
    setMessage(null);

    if (!proofNote.trim()) {
      setErrorMsg("Please enter identifying details to verify your claim.");
      return;
    }

    setClaimSubmitting(true);
    try {
      const { data, error } = await supabase
        .from("claims")
        .insert([
          {
            item_id: claimTargetItem.id,
            claimant_id: user.id,
            proof_note: proofNote.trim(),
            status: "pending",
          },
        ])
        .select()
        .single();

      if (error) throw new Error(error.message);

      setClaims((prev) => [data as ItemClaim, ...prev]);
      setMessage(`Claim submitted for "${claimTargetItem.title}".`);
      setProofNote("");
      setClaimTargetItem(null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to submit claim.");
    } finally {
      setClaimSubmitting(false);
    }
  }

  async function handleReviewClaim(claim: ItemClaim, decision: "approved" | "rejected") {
    setErrorMsg(null);
    setMessage(null);

    const { error: claimError } = await supabase
      .from("claims")
      .update({ status: decision })
      .eq("id", claim.id);

    if (claimError) {
      setErrorMsg(`Failed to update claim: ${claimError.message}`);
      return;
    }

    setClaims((prev) =>
      prev.map((c) => {
        if (c.id === claim.id) return { ...c, status: decision };
        if (decision === "approved" && c.item_id === claim.item_id && c.status === "pending") {
          return { ...c, status: "rejected" };
        }
        return c;
      })
    );

    if (decision === "approved") {
      const { error: itemError } = await supabase
        .from("items")
        .update({ status: "claimed" })
        .eq("id", claim.item_id);

      if (itemError) {
        setErrorMsg(`Claim approved, but item status update failed: ${itemError.message}`);
        return;
      }

      setItems((prev) =>
        prev.map((it) => (it.id === claim.item_id ? { ...it, status: "claimed" } : it))
      );
      setMessage("Claim approved. Item marked as claimed.");
    } else {
      setMessage("Claim declined.");
    }
  }

  async function handleMarkClaimed(id: string) {
    setErrorMsg(null);
    const { error } = await supabase
      .from("items")
      .update({ status: "claimed" })
      .eq("id", id);

    if (error) {
      setErrorMsg(`Failed to update status: ${error.message}`);
      return;
    }

    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status: "claimed" } : item))
    );
  }

  async function handleDeleteItem(id: string) {
    setErrorMsg(null);
    const { error } = await supabase.from("items").delete().eq("id", id);

    if (error) {
      setErrorMsg(`Failed to delete item: ${error.message}`);
      return;
    }

    setItems((prev) => prev.filter((item) => item.id !== id));
    if (selectedMatchTargetId === id) {
      setSelectedMatchTargetId(null);
    }
  }

  const stats = useMemo(() => {
    const total = items.length;
    const openCount = items.filter((i) => i.status === "open").length;
    const claimedCount = items.filter((i) => i.status === "claimed").length;
    const pendingClaimsCount = claims.filter((c) => c.status === "pending").length;
    return { total, openCount, claimedCount, pendingClaimsCount };
  }, [items, claims]);

  const smartMatches = useMemo(() => {
    const targetItem = items.find((i) => i.id === selectedMatchTargetId);
    if (!targetItem) return [];

    const oppositeType: ItemType = targetItem.type === "lost" ? "found" : "lost";
    const stopWords = new Set(["the", "and", "for", "with", "near", "from", "my", "lost", "found"]);

    const tokenize = (text: string) =>
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length > 2 && !stopWords.has(w));

    const targetTokens = new Set([
      ...tokenize(targetItem.title),
      ...tokenize(targetItem.location),
      ...tokenize(targetItem.description || ""),
    ]);

    return items
      .filter((candidate) => candidate.id !== targetItem.id && candidate.type === oppositeType)
      .map((candidate) => {
        let score = 0;
        const reasons: string[] = [];

        if (candidate.category === targetItem.category) {
          score += 30;
          reasons.push("Same category");
        }

        if (
          candidate.location.toLowerCase().includes(targetItem.location.toLowerCase()) ||
          targetItem.location.toLowerCase().includes(candidate.location.toLowerCase())
        ) {
          score += 25;
          reasons.push("Similar location");
        }

        const candidateTokens = new Set([
          ...tokenize(candidate.title),
          ...tokenize(candidate.location),
          ...tokenize(candidate.description || ""),
        ]);

        let keywordOverlap = 0;
        targetTokens.forEach((word) => {
          if (candidateTokens.has(word)) keywordOverlap += 1;
        });

        if (keywordOverlap > 0) {
          score += Math.min(keywordOverlap * 20, 45);
          reasons.push(`${keywordOverlap} keyword match`);
        }

        return { candidate, score, reasons };
      })
      .filter((entry) => entry.score >= 25)
      .sort((a, b) => b.score - a.score);
  }, [items, selectedMatchTargetId]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchesType = filterType === "all" || item.type === filterType;
      const matchesStatus = filterStatus === "all" || item.status === filterStatus;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.description || "").toLowerCase().includes(q);
      return matchesType && matchesStatus && matchesSearch;
    });
  }, [items, filterType, filterStatus, searchQuery]);

  const selectedTargetItem = items.find((i) => i.id === selectedMatchTargetId) || null;

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#F5F1E8] via-[#F2EDE2] to-[#EBE5D8] text-[#1C1917]">
      {/* Warm Frosted Top Bar */}
      <header className="sticky top-0 z-20 border-b border-[#E2DACB]/90 bg-[#F7F4EC]/85 backdrop-blur-xl">
        <div className="max-w-5xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#2F3E36]" />
            <span className="text-lg font-semibold tracking-[-0.025em] text-[#1C1917]">
              FindIt
            </span>
            <span className="hidden sm:inline text-[#C6BBA8]">•</span>
            <span className="hidden sm:inline text-xs font-normal text-[#6B6257]">
              Campus Lost &amp; Found
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {user ? (
              <>
                <span className="text-xs font-medium text-[#4A433A] bg-[#EAE3D5] px-3 py-1.5 rounded-full truncate max-w-[180px] sm:max-w-xs">
                  {user.email}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="text-xs font-medium text-[#292524] hover:text-[#1C1917] bg-[#FAF8F4] hover:bg-[#EAE3D5] border border-[#DDD4C4] px-3.5 py-1.5 rounded-full transition-all duration-150 active:scale-[0.97] cursor-pointer"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <span className="text-xs font-medium text-[#6B6257] bg-[#EAE3D5]/80 px-3.5 py-1.5 rounded-full">
                Viewing as Guest
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-5 py-10 space-y-10 apple-reveal">
        {/* Hero / Editorial Title + Minimal Metrics */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#E2DACB]">
          <div className="space-y-2 max-w-xl">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#8A7E6E]">
              Lost &amp; Found Directory
            </p>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-[#1C1917] leading-[1.12]">
              Everything around campus, accounted for.
            </h1>
            <p className="text-sm sm:text-[15px] text-[#665D52] leading-relaxed">
              Report lost belongings, log found items, match automatically, and verify ownership claims in one calm space.
            </p>
          </div>

          <div className="grid grid-cols-4 gap-4 sm:gap-6 shrink-0 pt-2 md:pt-0 bg-[#FAF8F4]/80 border border-[#E5DEC9] rounded-2xl px-5 py-3.5">
            <div>
              <p className="text-[11px] font-medium text-[#8A7E6E]">Reports</p>
              <p className="text-xl font-semibold tracking-tight text-[#1C1917] mt-0.5">
                {stats.total}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#8A7E6E]">Open</p>
              <p className="text-xl font-semibold tracking-tight text-[#2F3E36] mt-0.5">
                {stats.openCount}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#8A7E6E]">Claimed</p>
              <p className="text-xl font-semibold tracking-tight text-[#1C1917] mt-0.5">
                {stats.claimedCount}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#8A7E6E]">Pending</p>
              <p className="text-xl font-semibold tracking-tight text-[#8C5A2B] mt-0.5">
                {stats.pendingClaimsCount}
              </p>
            </div>
          </div>
        </section>

        {/* Status Toast / Banner */}
        {message && (
          <div className="px-4 py-3 rounded-2xl bg-[#FAF8F4] border border-[#D8CEB8] shadow-xs text-xs sm:text-sm text-[#292524] flex items-center justify-between gap-3">
            <span>{message}</span>
            <button
              type="button"
              onClick={() => setMessage(null)}
              className="text-xs font-medium text-[#786E60] hover:text-[#1C1917] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
        {errorMsg && (
          <div className="px-4 py-3 rounded-2xl bg-[#FDF2F0] border border-[#EBC5BE] text-xs sm:text-sm text-[#8E2D24] flex items-center justify-between gap-3">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-xs font-medium text-[#A63A30] hover:text-[#6E1E17] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Main Asymmetric Two-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Sign In + Report Composer */}
          <aside className="lg:col-span-5 space-y-6">
            {!user && (
              <div className="bg-[#FAF8F4] border border-[#E3DAC6] rounded-3xl p-6 shadow-[0_2px_10px_rgba(44,36,24,0.03)]">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-sm font-semibold tracking-[-0.015em] text-[#1C1917]">
                      {authMode === "login" ? "Sign in to FindIt" : "Create account"}
                    </h2>
                    <p className="text-xs text-[#6B6257] mt-0.5">
                      Authenticate to post reports or request claims.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAuthMode(authMode === "login" ? "signup" : "login")}
                    className="text-xs font-medium text-[#574E42] hover:text-[#1C1917] underline underline-offset-4 cursor-pointer"
                  >
                    {authMode === "login" ? "Sign up" : "Sign in"}
                  </button>
                </div>

                <form onSubmit={handleAuthSubmit} className="space-y-3">
                  <input
                    type="email"
                    required
                    placeholder="Email address"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-[#F3EFE6] border border-[#DFD6C3] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#968B7B] focus:bg-[#FFFDF9] focus:outline-none focus:border-[#2F3E36] transition"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Password (6+ characters)"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-[#F3EFE6] border border-[#DFD6C3] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#968B7B] focus:bg-[#FFFDF9] focus:outline-none focus:border-[#2F3E36] transition"
                  />
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full bg-[#2F3E36] hover:bg-[#222E27] disabled:opacity-50 text-[#FAF8F4] text-sm font-medium py-2.5 rounded-full transition-all duration-150 active:scale-[0.98] cursor-pointer"
                  >
                    {authLoading
                      ? "Please wait..."
                      : authMode === "login"
                      ? "Continue"
                      : "Create Account"}
                  </button>
                </form>
              </div>
            )}

            <div className="bg-[#FAF8F4] border border-[#E3DAC6] rounded-3xl p-6 shadow-[0_2px_10px_rgba(44,36,24,0.03)]">
              <div className="mb-5">
                <h2 className="text-base font-semibold tracking-[-0.015em] text-[#1C1917]">
                  New Report
                </h2>
                <p className="text-xs text-[#6B6257] mt-0.5">
                  Add clear details so matching items surface automatically.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Warm Segmented Control */}
                <div className="grid grid-cols-2 p-1 bg-[#EAE3D5] rounded-full">
                  <button
                    type="button"
                    onClick={() => setType("lost")}
                    className={`py-1.5 rounded-full text-xs font-medium transition-all duration-200 cursor-pointer ${
                      type === "lost"
                        ? "bg-[#FAF8F4] text-[#1C1917] shadow-2xs"
                        : "text-[#6B6257] hover:text-[#1C1917]"
                    }`}
                  >
                    Lost
                  </button>
                  <button
                    type="button"
                    onClick={() => setType("found")}
                    className={`py-1.5 rounded-full text-xs font-medium transition-all duration-200 cursor-pointer ${
                      type === "found"
                        ? "bg-[#FAF8F4] text-[#1C1917] shadow-2xs"
                        : "text-[#6B6257] hover:text-[#1C1917]"
                    }`}
                  >
                    Found
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#574E42] mb-1.5">
                    Title
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Matte black calculator, dorm key"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full bg-[#F3EFE6] border border-[#DFD6C3] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#968B7B] focus:bg-[#FFFDF9] focus:outline-none focus:border-[#2F3E36] transition"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#574E42] mb-1.5">
                      Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full bg-[#F3EFE6] border border-[#DFD6C3] rounded-xl px-3 py-2.5 text-sm text-[#1C1917] focus:bg-[#FFFDF9] focus:outline-none focus:border-[#2F3E36] transition"
                    >
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#574E42] mb-1.5">
                      Date
                    </label>
                    <input
                      type="date"
                      value={itemDate}
                      onChange={(e) => setItemDate(e.target.value)}
                      className="w-full bg-[#F3EFE6] border border-[#DFD6C3] rounded-xl px-3 py-2.5 text-sm text-[#1C1917] focus:bg-[#FFFDF9] focus:outline-none focus:border-[#2F3E36] transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#574E42] mb-1.5">
                    Location
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Library 2nd floor, Computer Lab, Cafeteria"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full bg-[#F3EFE6] border border-[#DFD6C3] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#968B7B] focus:bg-[#FFFDF9] focus:outline-none focus:border-[#2F3E36] transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#574E42] mb-1.5">
                    Notes
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Color, engravings, stickers, or identifying marks"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full bg-[#F3EFE6] border border-[#DFD6C3] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#968B7B] focus:bg-[#FFFDF9] focus:outline-none focus:border-[#2F3E36] transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#574E42] mb-1.5">
                    Contact
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Phone or campus email"
                    value={contactInfo}
                    onChange={(e) => setContactInfo(e.target.value)}
                    className="w-full bg-[#F3EFE6] border border-[#DFD6C3] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#968B7B] focus:bg-[#FFFDF9] focus:outline-none focus:border-[#2F3E36] transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#574E42] mb-1.5">
                    Photo
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-[#6B6257] file:mr-3 file:py-2 file:px-3.5 file:rounded-full file:border file:border-[#D9CEBA] file:text-xs file:font-medium file:bg-[#F3EFE6] file:text-[#292524] hover:file:bg-[#EAE3D5] file:transition cursor-pointer"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || !user}
                  className="w-full bg-[#2F3E36] hover:bg-[#222E27] disabled:opacity-45 text-[#FAF8F4] text-sm font-medium py-2.5 rounded-full transition-all duration-150 active:scale-[0.98] cursor-pointer"
                >
                  {!user
                    ? "Sign in to Publish"
                    : submitting
                    ? "Publishing..."
                    : `Publish ${type === "lost" ? "Lost" : "Found"} Report`}
                </button>
              </form>
            </div>
          </aside>

          {/* Right Column: Claim Composer, Smart Matches, Filter Bar & Listings */}
          <section className="lg:col-span-7 space-y-6">
            {claimTargetItem && (
              <div className="bg-[#FAF8F4] border border-[#CBBBA0] rounded-3xl p-6 shadow-sm apple-reveal">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-wider text-[#8A7E6E]">
                      Ownership Verification
                    </p>
                    <h3 className="text-sm font-semibold text-[#1C1917] mt-0.5">
                      Claim &ldquo;{claimTargetItem.title}&rdquo;
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setClaimTargetItem(null);
                      setProofNote("");
                    }}
                    className="text-xs font-medium text-[#6B6257] hover:text-[#1C1917] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                <form onSubmit={handleClaimSubmit} className="space-y-3">
                  <textarea
                    rows={2}
                    required
                    placeholder="Provide specific details that only the rightful owner would know..."
                    value={proofNote}
                    onChange={(e) => setProofNote(e.target.value)}
                    className="w-full bg-[#F3EFE6] border border-[#DFD6C3] rounded-xl px-3.5 py-2.5 text-sm text-[#1C1917] focus:bg-[#FFFDF9] focus:outline-none focus:border-[#2F3E36] transition"
                  />
                  <button
                    type="submit"
                    disabled={claimSubmitting}
                    className="bg-[#2F3E36] hover:bg-[#222E27] disabled:opacity-50 text-[#FAF8F4] text-xs font-medium px-4 py-2 rounded-full transition-all active:scale-[0.98] cursor-pointer"
                  >
                    {claimSubmitting ? "Submitting..." : "Submit Claim"}
                  </button>
                </form>
              </div>
            )}

            {selectedTargetItem && (
              <div className="bg-[#FAF8F4] border border-[#E3DAC6] rounded-3xl p-6 shadow-[0_2px_10px_rgba(44,36,24,0.03)] apple-reveal">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-wider text-[#8A7E6E]">
                      Smart Matches
                    </p>
                    <h3 className="text-sm font-semibold text-[#1C1917] mt-0.5">
                      Matches for &ldquo;{selectedTargetItem.title}&rdquo;
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedMatchTargetId(null)}
                    className="text-xs font-medium text-[#6B6257] hover:text-[#1C1917] cursor-pointer"
                  >
                    Close
                  </button>
                </div>

                {smartMatches.length === 0 ? (
                  <p className="text-xs text-[#6B6257]">
                    No matching reports yet. New submissions are evaluated automatically.
                  </p>
                ) : (
                  <div className="divide-y divide-[#EAE3D5]">
                    {smartMatches.map(({ candidate, score, reasons }) => (
                      <div
                        key={candidate.id}
                        className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-[#1C1917]">
                              {candidate.title}
                            </span>
                            <span className="text-[11px] font-medium text-[#4A433A] bg-[#EAE3D5] px-2.5 py-0.5 rounded-full">
                              {Math.min(score, 99)}% match
                            </span>
                          </div>
                          <p className="text-xs text-[#6B6257] mt-1">
                            {candidate.location} • {candidate.category}
                          </p>
                          <p className="text-[11px] text-[#8A7E6E] mt-0.5">
                            {reasons.join(" · ")}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Search & Segmented Filters */}
            <div className="bg-[#FAF8F4] border border-[#E3DAC6] rounded-3xl p-4 shadow-[0_2px_10px_rgba(44,36,24,0.03)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex p-1 bg-[#EAE3D5] rounded-full">
                  {(["all", "lost", "found"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setFilterType(tab)}
                      className={`px-3.5 py-1 rounded-full text-xs font-medium capitalize transition-all cursor-pointer ${
                        filterType === tab
                          ? "bg-[#FAF8F4] text-[#1C1917] shadow-2xs"
                          : "text-[#6B6257] hover:text-[#1C1917]"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                <div className="inline-flex p-1 bg-[#EAE3D5] rounded-full">
                  {(["all", "open", "claimed"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setFilterStatus(st)}
                      className={`px-3 py-1 rounded-full text-xs font-medium capitalize transition-all cursor-pointer ${
                        filterStatus === st
                          ? "bg-[#FAF8F4] text-[#1C1917] shadow-2xs"
                          : "text-[#6B6257] hover:text-[#1C1917]"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="text"
                placeholder="Search items, locations, or categories..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#F3EFE6] border border-[#DFD6C3] rounded-xl px-3.5 py-2 text-sm text-[#1C1917] placeholder:text-[#968B7B] focus:bg-[#FFFDF9] focus:outline-none focus:border-[#2F3E36] transition"
              />
            </div>

            {/* Feed Cards */}
            {loading ? (
              <div className="bg-[#FAF8F4] border border-[#E3DAC6] rounded-3xl p-12 text-center text-sm text-[#8A7E6E]">
                Loading reports...
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="bg-[#FAF8F4] border border-[#E3DAC6] rounded-3xl p-12 text-center text-sm text-[#8A7E6E]">
                No items match the current view.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredItems.map((item) => {
                  const isOwner = Boolean(user && item.user_id === user.id);
                  const itemClaims = claims.filter((c) => c.item_id === item.id);
                  const myClaim = user ? itemClaims.find((c) => c.claimant_id === user.id) : null;
                  const isApprovedClaimant = Boolean(
                    user && itemClaims.some((c) => c.claimant_id === user.id && c.status === "approved")
                  );
                  const canSeeContact = isOwner || isApprovedClaimant;

                  return (
                    <article
                      key={item.id}
                      className="group bg-[#FAF8F4] border border-[#E3DAC6] hover:border-[#CBBBA0] rounded-3xl p-5 shadow-[0_2px_10px_rgba(44,36,24,0.03)] hover:shadow-[0_14px_32px_-14px_rgba(44,36,24,0.12)] transition-all duration-300 hover:-translate-y-0.5 flex flex-col sm:flex-row gap-5 apple-reveal"
                    >
                      {item.image_url && (
                        <button
                          type="button"
                          onClick={() => setPreviewImage({ url: item.image_url!, title: item.title })}
                          className="w-full sm:w-32 h-32 rounded-2xl overflow-hidden bg-[#EFEAE0] border border-[#E2DACB] shrink-0 cursor-pointer"
                          title="Inspect photo"
                        >
                          <img
                            src={item.image_url}
                            alt={item.title}
                            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                          />
                        </button>
                      )}

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full capitalize ${
                              item.type === "lost"
                                ? "bg-[#F9E6E2] text-[#8E2D24]"
                                : "bg-[#E2ECE6] text-[#2F3E36]"
                            }`}
                          >
                            {item.type}
                          </span>
                          <span className="text-[11px] font-medium text-[#6B6257] bg-[#EFEAE0] px-2.5 py-0.5 rounded-full">
                            {item.category}
                          </span>
                          <span
                            className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full capitalize ${
                              item.status === "claimed"
                                ? "bg-[#2F3E36] text-[#FAF8F4]"
                                : "bg-[#F3EFE6] text-[#574E42]"
                            }`}
                          >
                            {item.status}
                          </span>
                          {isOwner && (
                            <span className="text-[11px] font-medium text-[#574E42] border border-[#D8CEB8] px-2.5 py-0.5 rounded-full">
                              Owner
                            </span>
                          )}
                        </div>

                        <h3 className="text-base sm:text-lg font-semibold tracking-[-0.015em] text-[#1C1917] mt-2.5 truncate">
                          {item.title}
                        </h3>

                        {item.description && (
                          <p className="text-sm text-[#665D52] mt-1 leading-relaxed">
                            {item.description}
                          </p>
                        )}

                        <div className="text-xs text-[#8A7E6E] mt-3 flex flex-wrap gap-x-4 gap-y-1">
                          <span>{item.location}</span>
                          <span>{item.item_date}</span>
                          <span className={canSeeContact ? "text-[#292524] font-medium" : "italic"}>
                            {canSeeContact
                              ? `Contact: ${item.contact_info}`
                              : "Contact visible after claim approval"}
                          </span>
                        </div>

                        {myClaim && !isOwner && (
                          <div className="mt-3 px-3.5 py-2 rounded-2xl bg-[#F3EFE6] border border-[#E2DACB] text-xs text-[#574E42]">
                            Claim:{" "}
                            <span className="font-semibold uppercase text-[#1C1917]">
                              {myClaim.status}
                            </span>{" "}
                            — &ldquo;{myClaim.proof_note}&rdquo;
                          </div>
                        )}

                        {isOwner && itemClaims.length > 0 && (
                          <div className="mt-4 bg-[#F3EFE6] border border-[#E2DACB] rounded-2xl p-3.5 space-y-2">
                            <p className="text-[11px] font-medium uppercase tracking-wider text-[#8A7E6E]">
                              Claims ({itemClaims.length})
                            </p>
                            {itemClaims.map((cl) => (
                              <div
                                key={cl.id}
                                className="bg-[#FAF8F4] border border-[#E3DAC6] rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                              >
                                <div>
                                  <p className="text-xs text-[#292524]">
                                    &ldquo;{cl.proof_note}&rdquo;
                                  </p>
                                  <span className="text-[11px] font-medium uppercase text-[#8A7E6E]">
                                    {cl.status}
                                  </span>
                                </div>
                                {cl.status === "pending" && item.status === "open" && (
                                  <div className="flex gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleReviewClaim(cl, "approved")}
                                      className="text-xs font-medium px-3 py-1 rounded-full bg-[#2F3E36] text-[#FAF8F4] hover:bg-[#222E27] transition cursor-pointer"
                                    >
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleReviewClaim(cl, "rejected")}
                                      className="text-xs font-medium px-3 py-1 rounded-full border border-[#D8CEB8] text-[#574E42] hover:bg-[#EAE3D5] transition cursor-pointer"
                                    >
                                      Decline
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="mt-4 pt-3 border-t border-[#EAE3D5] flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedMatchTargetId(item.id)}
                            className="text-xs font-medium px-3.5 py-1.5 rounded-full bg-[#EAE3D5] text-[#292524] hover:bg-[#DFD6C3] transition active:scale-[0.98] cursor-pointer"
                          >
                            Find Matches
                          </button>

                          {user && !isOwner && item.status === "open" && !myClaim && (
                            <button
                              type="button"
                              onClick={() => {
                                setClaimTargetItem(item);
                                setProofNote("");
                              }}
                              className="text-xs font-medium px-3.5 py-1.5 rounded-full bg-[#2F3E36] text-[#FAF8F4] hover:bg-[#222E27] transition active:scale-[0.98] cursor-pointer"
                            >
                              Claim Item
                            </button>
                          )}

                          {isOwner && item.status === "open" && (
                            <button
                              type="button"
                              onClick={() => handleMarkClaimed(item.id)}
                              className="text-xs font-medium px-3.5 py-1.5 rounded-full border border-[#D8CEB8] text-[#4A433A] hover:bg-[#EAE3D5] transition active:scale-[0.98] cursor-pointer"
                            >
                              Mark Claimed
                            </button>
                          )}

                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(item.id)}
                              className="text-xs font-medium px-3.5 py-1.5 rounded-full text-[#8E2D24] hover:bg-[#F9E6E2] transition active:scale-[0.98] cursor-pointer"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Warm Minimal Identification Footer */}
      <footer className="border-t border-[#E2DACB] bg-[#F7F4EC]/80 backdrop-blur-md mt-16">
        <div className="max-w-5xl mx-auto px-5 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6B6257]">
          <div className="flex items-center gap-2">
            <span className="font-medium text-[#1C1917]">{BUILDER_PROFILE.name}</span>
            <span>·</span>
            <span>{BUILDER_PROFILE.role}</span>
            <span className="hidden sm:inline">·</span>
            <span className="hidden sm:inline text-[#8A7E6E]">{BUILDER_PROFILE.note}</span>
          </div>

          <a
            href={BUILDER_PROFILE.githubUrl}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-[#4A433A] hover:text-[#1C1917] transition-colors"
          >
            GitHub ↗
          </a>
        </div>
      </footer>

      {/* Lightbox Image Modal */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-50 bg-[#1C1917]/55 backdrop-blur-md flex items-center justify-center p-5 apple-reveal"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#FAF8F4] rounded-3xl max-w-2xl w-full p-5 shadow-2xl border border-[#E2DACB] space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-sm font-semibold text-[#1C1917] truncate">
                {previewImage.title}
              </h4>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="text-xs font-medium px-3.5 py-1.5 rounded-full bg-[#EAE3D5] hover:bg-[#DFD6C3] text-[#1C1917] transition cursor-pointer"
              >
                Done
              </button>
            </div>
            <img
              src={previewImage.url}
              alt={previewImage.title}
              className="w-full max-h-[70vh] object-contain rounded-2xl bg-[#F3EFE6]"
            />
          </div>
        </div>
      )}
    </div>
  );
}