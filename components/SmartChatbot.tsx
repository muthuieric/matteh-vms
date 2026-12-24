"use client";

import { useState, useEffect, useRef } from "react";
import { MessageSquare, X, Send } from "lucide-react";
import { PRICE_PER_VISITOR } from "@/lib/billing/pricing";
import { BRAND_NAME, BRAND_SUPPORT_WHATSAPP } from "@/lib/brand";

export default function SmartChatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Array<{
    id: number;
    text: string;
    sender: "user" | "bot";
    action?: { url: string; label: string };
  }>>([
    {
      id: 1,
      text: `Hello! 👋 I'm the ${BRAND_NAME} assistant. Ask me about pricing, how it works, type 'register' to get started, or type 'support' to report an issue.`,
      sender: "bot",
    },
  ]);
  const [inputValue, setInputValue] = useState("");
  /** A reply is on its way; the next message waits for it. */
  const [replying, setReplying] = useState(false);
  const replyPending = useRef(false);

  const [flowState, setFlowState] = useState<
    | "idle"
    | "awaiting_problem_company"
    | "awaiting_problem_desc"
    | "awaiting_reg_name"
    | "awaiting_reg_company"
    | "awaiting_reg_location"
    | "awaiting_reg_industry"
  >("idle");

  const [tempData, setTempData] = useState({
    name: "",
    company: "",
    location: "",
    industry: "",
    problem: "",
  });

  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  const close = () => {
    setIsOpen(false);
    toggleRef.current?.focus();
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages, replying]);

  const handleSendMessage = (formEvent?: React.FormEvent, textOverride?: string) => {
    if (formEvent) formEvent.preventDefault();
    const text = (textOverride || inputValue).trim();
    if (!text || replyPending.current) return;
    replyPending.current = true;
    setReplying(true);

    setMessages((prev) => [...prev, { id: Date.now(), text, sender: "user" as const }]);
    if (!textOverride) setInputValue("");

    setTimeout(() => {
      replyPending.current = false;
      setReplying(false);
      if (flowState === "awaiting_problem_company") {
        setTempData((prev) => ({ ...prev, company: text }));
        setFlowState("awaiting_problem_desc");
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now(),
            text: "Thanks. Now, please describe the exact issue or problem you are facing.",
            sender: "bot" as const,
          },
        ]);
        return;
      }

      if (flowState === "awaiting_problem_desc") {
        const problem = text;
        setFlowState("idle");

        const waText = encodeURIComponent(
          `*Support Ticket*\nCompany: ${tempData.company}\nIssue: ${problem}`
        );
        const waLink = `https://wa.me/${BRAND_SUPPORT_WHATSAPP}?text=${waText}`;

        setMessages((prev) => [
          ...prev,
          {
            id: Date.now(),
            text: "I've drafted your support ticket. Click the button below to send it directly to our technical team on WhatsApp so we can resolve this immediately.",
            sender: "bot" as const,
            action: { label: "Send Ticket to Support", url: waLink },
          },
        ]);
        setTempData({ name: "", company: "", location: "", industry: "", problem: "" });
        return;
      }

      if (flowState === "awaiting_reg_name") {
        setTempData((prev) => ({ ...prev, name: text }));
        setFlowState("awaiting_reg_company");
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now(),
            text: `Nice to meet you, ${text}! What is the name of your Company or Building?`,
            sender: "bot" as const,
          },
        ]);
        return;
      }

      if (flowState === "awaiting_reg_company") {
        setTempData((prev) => ({ ...prev, company: text }));
        setFlowState("awaiting_reg_location");
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now(),
            text: "Got it. Where is your company located?",
            sender: "bot" as const,
          },
        ]);
        return;
      }

      if (flowState === "awaiting_reg_location") {
        setTempData((prev) => ({ ...prev, location: text }));
        setFlowState("awaiting_reg_industry");
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now(),
            text: "And finally, what does your company do? (e.g., Commercial Real Estate, Tech Hub, School)",
            sender: "bot" as const,
          },
        ]);
        return;
      }

      if (flowState === "awaiting_reg_industry") {
        const industry = text;
        setFlowState("idle");

        const waText = encodeURIComponent(
          `*New Client Registration Request*\nName: ${tempData.name}\nCompany: ${tempData.company}\nLocation: ${tempData.location}\nIndustry: ${industry}\n\n*Note:* Client completed the chatbot intake. Let's get them set up!`
        );
        const waLink = `https://wa.me/${BRAND_SUPPORT_WHATSAPP}?text=${waText}`;

        setMessages((prev) => [
          ...prev,
          {
            id: Date.now(),
            text: "Perfect! I have all your details. Click the button below to connect directly with our sales team on WhatsApp to finalize your registration.",
            sender: "bot" as const,
            action: { label: "Chat with Sales", url: waLink },
          },
        ]);
        setTempData({ name: "", company: "", location: "", industry: "", problem: "" });
        return;
      }

      const lowerInput = text.toLowerCase();

      if (lowerInput.match(/\b(hi|hello|hey|hii|heya|greetings)\b/)) {
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now(),
            text: "Hello! 👋 How can I help you today? You can ask me about pricing, how the system works, or type 'register' to get started.",
            sender: "bot" as const,
          },
        ]);
      } else if (
        lowerInput.includes("support") ||
        lowerInput.includes("problem") ||
        lowerInput.includes("issue") ||
        lowerInput.includes("ticket") ||
        lowerInput.includes("help") ||
        lowerInput.includes("error")
      ) {
        setFlowState("awaiting_problem_company");
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now(),
            text: "I'm sorry to hear you're experiencing an issue. Let's create a support ticket for you. First, what is your Company or Building Name?",
            sender: "bot" as const,
          },
        ]);
      } else if (
        lowerInput.includes("pric") ||
        lowerInput.includes("cost") ||
        lowerInput.includes("pay") ||
        lowerInput.includes("plan") ||
        lowerInput.includes("subscription")
      ) {
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now(),
            text: `There is one simple price: KES ${PRICE_PER_VISITOR} for each visitor you check in, paid with M-Pesa. There is no monthly fee, and the first month is free.`,
            sender: "bot" as const,
          },
        ]);
      } else if (
        lowerInput.includes("how") ||
        lowerInput.includes("work") ||
        lowerInput.includes("feature") ||
        lowerInput.includes("detail") ||
        lowerInput.includes("about")
      ) {
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now(),
            text: `With ${BRAND_NAME}, visitors self-register via QR code, the system checks your restricted list automatically, and guards use a live dashboard for instant approvals. No special hardware is needed.`,
            sender: "bot" as const,
          },
        ]);
      } else if (
        lowerInput.includes("register") ||
        lowerInput.includes("buy") ||
        lowerInput.includes("trial") ||
        lowerInput.includes("sales") ||
        lowerInput.includes("start")
      ) {
        setFlowState("awaiting_reg_name");
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now(),
            text: "Let's get your building secured! To start the setup process, what is your Name?",
            sender: "bot" as const,
          },
        ]);
      } else {
        const waText = encodeURIComponent(`Hi, I have a question from the website: "${text}"`);
        const waLink = `https://wa.me/${BRAND_SUPPORT_WHATSAPP}?text=${waText}`;

        setMessages((prev) => [
          ...prev,
          {
            id: Date.now(),
            text: "I'm just a simple bot and I'm not sure how to answer that! Please click the button below to ask our team directly on WhatsApp.",
            sender: "bot" as const,
            action: { label: "Ask on WhatsApp", url: waLink },
          },
        ]);
      }
    }, 600);
  };

  const quickActions = [
    { label: "Report a Problem", text: "I need support for a problem" },
    { label: "Check Pricing", text: "Tell me about pricing" },
    { label: "Register Account", text: "I want to register an account" },
  ];

  return (
    <div className="fixed bottom-4 right-4 z-[100] flex flex-col items-end sm:bottom-6 sm:right-6 print:hidden">
      {isOpen && (
        <div
          role="dialog"
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
          }}
          aria-label={`${BRAND_NAME} assistant`}
          className="mb-3 flex h-[min(480px,calc(100dvh-6rem))] w-[calc(100vw-2rem)] max-w-[370px] flex-col overflow-hidden rounded-[12px] border border-[#DCE2EA] bg-[#FFFFFF] shadow-2xl"
        >
          {/* Chat Header */}
          <div className="flex items-center justify-between border-b-4 border-b-[#F68220] bg-[#0D2842] px-4 py-3.5 text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#102A47] border border-[#0A7BA7]/40 text-[11px] font-bold tracking-wider text-[#F68220]">
                M
              </div>
              <div>
                <h3 className="m-0 text-sm font-bold text-white">{BRAND_NAME} assistant</h3>
                <p className="m-0 text-[11px] text-[#C9D3DF]">Support &amp; onboarding</p>
              </div>
            </div>
            <button
              type="button"
              onClick={close}
              aria-label="Close assistant"
              className="flex h-11 w-11 items-center justify-center rounded-lg text-[#C9D3DF] transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Chat Messages */}
          <div role="log" aria-label="Messages" tabIndex={0} className="flex-1 space-y-3 overflow-y-auto bg-[#F5F7FA] p-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.sender === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`flex max-w-[85%] flex-col gap-2 ${
                    msg.sender === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      msg.sender === "user"
                        ? "bg-[#0D2842] text-white"
                        : "border border-[#DCE2EA] bg-[#FFFFFF] text-[#26384D]"
                    }`}
                  >
                    <span>{msg.text}</span>
                  </div>
                  {msg.action && (
                    <a
                      href={msg.action.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A6A90] hover:bg-[#0A7BA7] min-h-11 px-3.5 py-2 text-sm font-semibold text-white transition-colors"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-[#F68220]" /> {msg.action.label}
                    </a>
                  )}
                </div>
              </div>
            ))}
            {replying && <p className="m-0 text-sm text-[#4A5B70]">Writing a reply...</p>}
            <div ref={chatEndRef} />
          </div>

          {/* Input Area */}
          <div className="border-t border-[#DCE2EA] bg-[#FFFFFF] p-3">
            {flowState === "idle" && (
              <div className="mb-2 flex flex-wrap gap-2">
                {quickActions.map((action, i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={replying}
                    onClick={() => handleSendMessage(undefined, action.text)}
                    className="whitespace-nowrap rounded-lg border border-[#DCE2EA] bg-[#F8FAFC] min-h-10 px-3 text-sm font-medium text-[#0D2842] transition-colors hover:bg-[#E8EEF4] cursor-pointer"
                  >
                    {action.label}
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={handleSendMessage} className="relative">
              <input
                ref={inputRef}
                type="text"
                aria-label="Your message"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Type your message..."
                className="h-12 w-full rounded-lg border border-[#C3CCD8] bg-[#F8FAFC] pl-3 pr-14 text-base text-[#0D2842] focus:border-[#0A6A90] focus:bg-white sm:text-sm"
              />
              <button
                type="submit"
                disabled={!inputValue.trim() || replying}
                aria-label="Send message"
                className="absolute right-1 top-1 flex h-10 w-10 items-center justify-center rounded-md bg-[#0D2842] text-white transition-colors hover:bg-[#0A7BA7] disabled:opacity-40 cursor-pointer"
              >
                <Send className="h-4 w-4 text-[#F68220]" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Floating Toggle Button */}
      <button
        ref={toggleRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={isOpen ? "Close chat assistant" : "Open chat assistant"}
        aria-expanded={isOpen}
        className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/20 border-b-4 border-b-[#F68220] bg-[#0D2842] text-white shadow-lg transition-colors hover:bg-[#0A7BA7] cursor-pointer"
      >
        {isOpen ? (
          <X className="h-5 w-5 text-[#F68220]" />
        ) : (
          <MessageSquare className="h-5 w-5 text-[#F68220]" />
        )}
      </button>
    </div>
  );
}