"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, Building2, User, Mail, Lock, ArrowRight, ShieldCheck, Phone, MapPin, CheckCircle2, AlertCircle, Image, Eye, EyeOff, X, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";

export default function RegisterPage() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [registerShowPassword, setRegisterShowPassword] = useState(false);
  const [registerConfirmShowPassword, setRegisterConfirmShowPassword] = useState(false);
  
  const [formData, setFormData] = useState({
    companyName: "",
    address: "",
    fullName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    logoUrl: "",
  });
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);

  const validateField = (name: string, value: string): string | null => {
    switch (name) {
      case "companyName":
        if (!value.trim()) return "Company name is required";
        if (value.trim().length < 2) return "Company name must be at least 2 characters";
        break;
      case "address":
        if (!value.trim()) return "Address is required";
        break;
      case "fullName":
        if (!value.trim()) return "Full name is required";
        if (value.trim().length < 2) return "Name must be at least 2 characters";
        break;
      case "email":
        if (!value.trim()) return "Email is required";
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return "Enter a valid email address";
        break;
      case "phone":
        if (!value.trim()) return "Phone number is required";
        const cleaned = value.replace(/\D/g, '');
        if (!/^254[17]\d{8}$/.test(cleaned) && !/^0[17]\d{8}$/.test(cleaned)) {
          return "Enter a valid Kenyan phone number (e.g., 0712345678)";
        }
        break;
      case "password":
        if (!value) return "Password is required";
        if (value.length < 8) return "Password must be at least 8 characters";
        if (!/[A-Z]/.test(value)) return "Password must contain at least one uppercase letter";
        if (!/[a-z]/.test(value)) return "Password must contain at least one lowercase letter";
        if (!/\d/.test(value)) return "Password must contain at least one number";
        if (!/[@$!%*?&]/.test(value)) return "Password must contain at least one special character (@$!%*?&)";
        break;
      case "confirmPassword":
        if (!value) return "Please confirm your password";
        if (value !== formData.password) return "Passwords do not match";
        break;
    }
    return null;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    
    // Real-time validation
    const error = validateField(name, value);
    setErrors(prev => ({ ...prev, [name]: error || "" }));
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    const error = validateField(name, value);
    setErrors(prev => ({ ...prev, [name]: error || "" }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate all fields
    const newErrors: Record<string, string> = {};
    let hasErrors = false;
    
    (Object.keys(formData) as Array<keyof typeof formData>).forEach(key => {
      const error = validateField(key, formData[key]);
      if (error) {
        newErrors[key] = error;
        hasErrors = true;
      }
    });

    setErrors(newErrors);
    if (hasErrors) return;

    setLoading(true);

    try {
      let logoUrl = formData.logoUrl;

      // Upload logo file first if one was selected
      if (logoFile) {
        const uploadFormData = new FormData();
        uploadFormData.append("file", logoFile);
        uploadFormData.append("companyId", ""); // empty for registration (pre-auth)

        const uploadRes = await fetch("/api/upload", {
          method: "POST",
          body: uploadFormData,
        });

        const uploadData = await uploadRes.json();
        if (!uploadRes.ok || !uploadData.url) {
          throw new Error(uploadData.error || "Logo upload failed");
        }
        logoUrl = uploadData.url;
      }

      const response = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...formData, logoUrl }),
      });

      const data = await response.json();

      if (data.error) {
        toast({
          type: "error",
          title: "Registration failed",
          description: data.error,
        });
      } else {
        setSuccess(true);
        toast({
          type: "success",
          title: "Application submitted",
          description: "Your account is under review. You'll receive an email once approved.",
        });
      }
    } catch (error) {
      console.error(error);
      toast({
        type: "error",
        title: "Upload failed",
        description: error instanceof Error ? error.message : "A network error occurred. Please try again.",
      });
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl border border-zinc-100 p-8 text-center space-y-6 animate-in zoom-in-95 duration-500">
          <div className="w-20 h-20 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-4 border-8 border-green-500/10">
            <ShieldCheck className="w-10 h-10 text-green-600" />
          </div>
          <h2 className="text-3xl font-extrabold text-zinc-900 tracking-tight">Application Received</h2>
          <p className="text-zinc-500 leading-relaxed text-sm">
            Thank you for registering <strong>{formData.companyName}</strong>. Your account is currently under review by our administration team. 
          </p>
          <div className="bg-blue-50 text-blue-800 p-4 rounded-xl text-sm font-medium border border-blue-100">
            Once approved, you will receive an email and your <strong>1-Month Free Trial</strong> will begin instantly.
          </div>
          <Button className="w-full h-12 text-base font-bold" asChild>
            <Link href="/login">Return to Login</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-zinc-50">
      {/* Left Side - Form */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-12 relative z-10 h-screen overflow-y-auto">
        <div className="max-w-md w-full space-y-8 bg-white p-8 sm:p-10 rounded-3xl shadow-2xl border border-zinc-100 my-auto">
          
          <div className="text-center">
            <div className="mx-auto w-12 h-12 bg-zinc-900 rounded-xl flex items-center justify-center mb-6 shadow-md">
              <Building2 className="w-6 h-6 text-white" />
            </div>
            <h2 className="text-3xl font-extrabold text-zinc-900 tracking-tight">Register your Building</h2>
            <p className="text-zinc-500 mt-2 text-sm">Create an admin account to start your 1-month free trial.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5 mt-8">
            <div className="space-y-1.5">
              <Label className="text-zinc-700 font-semibold">Company / Building Name</Label>
              <div className="relative">
                <Building2 className="absolute left-3 top-3 h-5 w-5 text-zinc-400" />
                <Input 
                  name="companyName"
                  required 
                  placeholder="e.g. Skyline Towers" 
                  className="pl-10 h-11 bg-zinc-50 border-zinc-200 focus:bg-white focus:ring-2 focus:ring-zinc-900"
                  value={formData.companyName}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  aria-invalid={!!errors.companyName}
                  aria-describedby={errors.companyName ? "companyName-error" : undefined}
                />
              </div>
              {errors.companyName && (
                <p id="companyName-error" className="text-red-500 text-sm flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> {errors.companyName}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-zinc-700 font-semibold">Physical Address</Label>
              <div className="relative">
                <MapPin className="absolute left-3 top-3 h-5 w-5 text-zinc-400" />
                <Input 
                  name="address"
                  required 
                  placeholder="e.g. Westlands, Nairobi" 
                  className="pl-10 h-11 bg-zinc-50 border-zinc-200 focus:bg-white focus:ring-2 focus:ring-zinc-900"
                  value={formData.address}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  aria-invalid={!!errors.address}
                  aria-describedby={errors.address ? "address-error" : undefined}
                />
              </div>
              {errors.address && (
                <p id="address-error" className="text-red-500 text-sm flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> {errors.address}
                </p>
              )}
            </div>

            <div className="space-y-1.5 pt-2">
              <Label className="text-zinc-700 font-semibold">Company Logo (Optional)</Label>
              <div className="relative flex flex-col items-center">
                {logoPreview ? (
                  <div className="relative group">
                    <img
                      src={logoPreview}
                      alt="Company Logo Preview"
                      className="w-32 h-32 rounded-xl object-cover border-2 border-zinc-200 bg-white shadow-sm"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setLogoFile(null);
                        setLogoPreview(null);
                        setFormData(prev => ({ ...prev, logoUrl: "" }));
                      }}
                      className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600 transition-colors"
                      aria-label="Remove logo"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <div className="w-32 h-32 rounded-xl border-2 border-dashed border-zinc-300 bg-zinc-50 flex items-center justify-center hover:border-zinc-400 hover:bg-zinc-100 transition-colors cursor-pointer group relative overflow-hidden">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (file.size > 5 * 1024 * 1024) {
                          toast({
                            type: "error",
                            title: "File too large",
                            description: "Maximum size is 5MB.",
                          });
                          return;
                        }
                        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
                          toast({
                            type: "error",
                            title: "Invalid file type",
                            description: "Only JPG, PNG, and WebP are allowed.",
                          });
                          return;
                        }
                        setLogoFile(file);
                        setLogoPreview(URL.createObjectURL(file));
                      }}
                    />
                    <div className="flex flex-col items-center gap-2 opacity-60 group-hover:opacity-100 transition-opacity">
                      <Upload className="w-8 h-8 text-zinc-400 group-hover:text-zinc-600" />
                      <p className="text-xs text-zinc-500 font-medium">Upload company logo</p>
                      <p className="text-[10px] text-zinc-400">JPG, PNG, WebP • Max 5MB</p>
                    </div>
                  </div>
                )}
              </div>
              <p className="text-xs text-zinc-500 text-center">Add a logo now or upload later in Settings</p>
            </div>

            <div className="space-y-1.5 pt-2">
              <Label className="text-zinc-700 font-semibold">Admin Full Name</Label>
              <div className="relative">
                <User className="absolute left-3 top-3 h-5 w-5 text-zinc-400" />
                <Input 
                  name="fullName"
                  required 
                  placeholder="John Doe" 
                  className="pl-10 h-11 bg-zinc-50 border-zinc-200 focus:bg-white focus:ring-2 focus:ring-zinc-900"
                  value={formData.fullName}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  aria-invalid={!!errors.fullName}
                  aria-describedby={errors.fullName ? "fullName-error" : undefined}
                />
              </div>
              {errors.fullName && (
                <p id="fullName-error" className="text-red-500 text-sm flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> {errors.fullName}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-zinc-700 font-semibold">Work Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 h-5 w-5 text-zinc-400" />
                  <Input 
                    name="email"
                    required 
                    type="email" 
                    placeholder="admin@building.com" 
                    className="pl-10 h-11 bg-zinc-50 border-zinc-200 focus:bg-white focus:ring-2 focus:ring-zinc-900"
                    value={formData.email}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? "email-error" : undefined}
                  />
                </div>
                {errors.email && (
                  <p id="email-error" className="text-red-500 text-sm flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> {errors.email}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-zinc-700 font-semibold">Phone Number</Label>
                <div className="relative">
                  <Phone className="absolute left-3 top-3 h-5 w-5 text-zinc-400" />
                  <Input 
                    name="phone"
                    required 
                    type="tel" 
                    placeholder="0712 345 678" 
                    className="pl-10 h-11 bg-zinc-50 border-zinc-200 focus:bg-white focus:ring-2 focus:ring-zinc-900"
                    value={formData.phone}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    aria-invalid={!!errors.phone}
                    aria-describedby={errors.phone ? "phone-error" : undefined}
                  />
                </div>
                {errors.phone && (
                  <p id="phone-error" className="text-red-500 text-sm flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> {errors.phone}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="space-y-1.5">
                <Label className="text-zinc-700 font-semibold">Secure Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-5 w-5 text-zinc-400" />
                  <Input 
                    name="password"
                    required 
                    type={registerShowPassword ? "text" : "password"} 
                    minLength={8}
                    placeholder="Min 8 chars, 1 uppercase, 1 symbol" 
                    className="pl-10 pr-10 h-11 bg-zinc-50 border-zinc-200 focus:bg-white focus:ring-2 focus:ring-zinc-900"
                    value={formData.password}
                    onChange={(e) => setFormData(prev => ({ ...prev, password: e.target.value }))}
                    onBlur={handleBlur}
                    aria-invalid={!!errors.password}
                    aria-describedby={errors.password ? "password-error" : undefined}
                  />
                  <button
                    type="button"
                    onClick={() => setRegisterShowPassword(!registerShowPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 transition-colors"
                    aria-label={registerShowPassword ? "Hide password" : "Show password"}
                  >
                    {registerShowPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
                {errors.password && (
                  <p id="password-error" className="text-red-500 text-sm flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> {errors.password}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-zinc-700 font-semibold">Confirm Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-5 w-5 text-zinc-400" />
                  <Input 
                    name="confirmPassword"
                    required 
                    type={registerConfirmShowPassword ? "text" : "password"} 
                    minLength={8}
                    placeholder="Retype password" 
                    className="pl-10 pr-10 h-11 bg-zinc-50 border-zinc-200 focus:bg-white focus:ring-2 focus:ring-zinc-900"
                    value={formData.confirmPassword}
                    onChange={(e) => setFormData(prev => ({ ...prev, confirmPassword: e.target.value }))}
                    onBlur={handleBlur}
                    aria-invalid={!!errors.confirmPassword}
                    aria-describedby={errors.confirmPassword ? "confirmPassword-error" : undefined}
                  />
                  <button
                    type="button"
                    onClick={() => setRegisterConfirmShowPassword(!registerConfirmShowPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 transition-colors"
                    aria-label={registerConfirmShowPassword ? "Hide password" : "Show password"}
                  >
                    {registerConfirmShowPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
                {errors.confirmPassword && (
                  <p id="confirmPassword-error" className="text-red-500 text-sm flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> {errors.confirmPassword}
                  </p>
                )}
              </div>
            </div>

            <Button type="submit" className="w-full h-12 mt-6 text-base font-bold bg-zinc-900 hover:bg-zinc-800 shadow-lg" disabled={loading}>
              {loading ? <><Loader2 className="w-5 h-5 mr-2 animate-spin"/> Processing...</> : <>Submit Application <ArrowRight className="w-5 h-5 ml-2"/></>}
            </Button>
          </form>

          <p className="text-center text-sm text-zinc-500 mt-6 pb-4">
            Already have an account? <Link href="/login" className="text-blue-600 font-semibold hover:underline">Sign in here</Link>
          </p>
        </div>
      </div>

      {/* Right Side - Branding / Marketing */}
      <div className="hidden lg:flex flex-1 bg-zinc-900 text-white flex-col justify-center px-16 relative overflow-hidden">
        {/* Abstract Background Design */}
        <div className="absolute top-0 right-0 w-[800px] h-[800px] bg-blue-600/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3 pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-[600px] h-[600px] bg-purple-600/10 rounded-full blur-3xl translate-y-1/3 -translate-x-1/4 pointer-events-none" />

        <div className="relative z-10 max-w-lg">
          <h1 className="text-5xl font-black tracking-tight mb-6 leading-tight">Modernize your visitor management.</h1>
          <p className="text-xl text-zinc-400 mb-10 leading-relaxed">
            Join the platform that secures buildings, streamlines check-ins, and provides real-time analytics.
          </p>
          
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center shrink-0 border border-white/20">
                <ShieldCheck className="w-6 h-6 text-blue-400" />
              </div>
              <div>
                <h3 className="font-bold text-lg">Bank-Grade Security</h3>
                <p className="text-zinc-400 text-sm">Full digital logs and instantaneous guard alerts.</p>
              </div>
            </div>
            
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center shrink-0 border border-white/20">
                <Building2 className="w-6 h-6 text-green-400" />
              </div>
              <div>
                <h3 className="font-bold text-lg">Multi-Tenant Architecture</h3>
                <p className="text-zinc-400 text-sm">Manage entire departments and rule sets seamlessly.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}