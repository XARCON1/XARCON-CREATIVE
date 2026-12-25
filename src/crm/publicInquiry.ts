type PublicInquiryInput = {
  name: string;
  email: string;
  phone: string;
  company?: string;
  need: string;
  budget?: string;
  message: string;
  website?: string;
};

export async function submitPublicInquiry(input: PublicInquiryInput) {
  const response = await fetch("/api/inquiry", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || typeof result.id !== "string") throw new Error(result.error || "inquiry-unavailable");
  return result.id as string;
}
