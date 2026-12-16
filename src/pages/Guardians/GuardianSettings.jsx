import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import {
  ChevronLeftIcon,
  PencilSquareIcon,
  EnvelopeIcon,
  PhoneIcon,
  KeyIcon,
} from "@heroicons/react/24/outline";
import GuardianDashboardLayout from "../../components/private/Guardians/GuardianDashboardLayout.jsx";
import {
  OTPModal,
  PasswordChangeModal,
  SuccessModal,
  ContactInputModal,
} from "../../components/private/Students/SettingsModals.jsx";

const API_BASE_URL =
  process.env.REACT_APP_API_URL || "http://tutorialcenter-back.test" || "http://localhost:8000";

function resolveStorageImage(path) {
  if (!path) return null;
  const trimmed = String(path).trim();
  if (/^(https?:\/\/|data:|blob:)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/storage/")) return `${API_BASE_URL.replace("/api", "")}${trimmed}`;
  if (trimmed.startsWith("storage/")) return `${API_BASE_URL.replace("/api", "")}/${trimmed}`;
  return `${API_BASE_URL.replace("/api", "")}/storage/${trimmed.replace(/^\/+/, "")}`;
}

export default function GuardianSettings() {
  const [guardian, setGuardian] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("guardian_info") || "null");
    } catch {
      return null;
    }
  });
  const token = localStorage.getItem("guardian_token");

  // "menu" | "edit_profile" (mirrors StudentSettings UX)
  const [activeView, setActiveView] = useState("menu");

  // Account Flow Modal States ('input' | 'otp' | 'password' | 'success' | null)
  const [modalType, setModalType] = useState(null);
  const [flowContext, setFlowContext] = useState(null); // 'password' | 'email' | 'phone'
  const [flowTarget, setFlowTarget] = useState("");
  const [otpToken, setOtpToken] = useState("");
  const [modalLoading, setModalLoading] = useState(false);
  const [modalTitle, setModalTitle] = useState("");
  const [modalMessage, setModalMessage] = useState("");

  const [formData, setFormData] = useState({
    firstname: "",
    middlename: "",
    surname: "",
    gender: "",
    date_of_birth: "",
    location: "",
    address: "",
  });
  const [profilePicture, setProfilePicture] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [fetchingProfile, setFetchingProfile] = useState(false);
  const [errors, setErrors] = useState({});
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const syncGuardianState = useCallback((g) => {
    if (!g) return;
    setGuardian(g);
    try {
      localStorage.setItem("guardian_info", JSON.stringify(g));
    } catch {}
    setFormData({
      firstname: g.firstname || "",
      middlename: g.middlename || "",
      surname: g.surname || "",
      gender: g.gender || "",
      date_of_birth: g.date_of_birth ? String(g.date_of_birth).split("T")[0] : "",
      location: g.location || "",
      address: g.address || "",
    });
    if (g.profile_picture) {
      setPreviewImage(resolveStorageImage(g.profile_picture));
    }
  }, []);

  useEffect(() => {
    if (guardian && !fetchingProfile) {
      setFormData((prev) => {
        if (prev.firstname || prev.surname || prev.location || prev.address) {
          return prev;
        }
        return {
          firstname: guardian.firstname || "",
          middlename: guardian.middlename || "",
          surname: guardian.surname || "",
          gender: guardian.gender || "",
          date_of_birth: guardian.date_of_birth
            ? String(guardian.date_of_birth).split("T")[0]
            : "",
          location: guardian.location || "",
          address: guardian.address || "",
        };
      });
      setPreviewImage((prev) =>
        prev || (guardian.profile_picture ? resolveStorageImage(guardian.profile_picture) : null)
      );
    }
  }, [guardian, fetchingProfile]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const fetchProfile = async () => {
      setFetchingProfile(true);
      try {
        const res = await axios.get(`${API_BASE_URL}/api/guardians/profile`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        });
        const fresh = res.data?.guardian || res.data?.data;
        if (active && fresh) {
          syncGuardianState(fresh);
        }
      } catch (err) {
        console.warn("[GuardianSettings] Could not refresh guardian profile:", err);
      } finally {
        if (active) setFetchingProfile(false);
      }
    };
    fetchProfile();
    return () => {
      active = false;
    };
  }, [token, syncGuardianState]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: null }));
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfilePicture(file);
    setPreviewImage(URL.createObjectURL(file));
    if (errors.profile_picture) {
      setErrors((prev) => ({ ...prev, profile_picture: null }));
    }
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrors({});

    const data = new FormData();
    Object.keys(formData).forEach((key) => {
      if (formData[key]) data.append(key, formData[key]);
    });
    if (profilePicture) {
      data.append("profile_picture", profilePicture);
    }

    try {
      const response = await axios.post(`${API_BASE_URL}/api/guardians/profile/update`, data, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "multipart/form-data",
          Accept: "application/json",
        },
      });

      if (response.status === 200) {
        setToast({
          type: "success",
          message: response.data?.message || "Profile updated successfully.",
        });
        const updated = response.data?.guardian || { ...(guardian || {}), ...formData };
        setProfilePicture(null);
        syncGuardianState(updated);
      }
    } catch (error) {
      if (error.response?.status === 422) {
        setErrors(error.response.data?.errors || {});
      } else {
        setToast({
          type: "error",
          message:
            error.response?.data?.message || "An unexpected error occurred. Please try again.",
        });
      }
    } finally {
      setLoading(false);
    }
  };

  // Contact & Password Flow Methods (mirrors StudentSettings)
  const closeModals = () => {
    setModalType(null);
    setFlowContext(null);
    setFlowTarget("");
    setOtpToken("");
    setModalLoading(false);
  };

  const requestOTP = async (context, target) => {
    if (modalLoading) return;
    if (!target || !String(target).trim()) {
      setToast({
        type: "error",
        message: "No registered email or phone number found on your guardian account.",
      });
      return;
    }

    setModalLoading(true);
    try {
      const trimmedTarget = String(target).trim();
      const isPassword = context === "password";
      const endpoint = isPassword
        ? `${API_BASE_URL}/api/guardians/forget-password`
        : `${API_BASE_URL}/api/guardians/contact/change/request`;

      let payload;
      if (isPassword) {
        const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedTarget);
        payload = isEmail ? { email: trimmedTarget } : { tel: trimmedTarget };
      } else {
        payload = { type: context, value: trimmedTarget };
      }

      const res = await axios.post(endpoint, payload, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      });

      if (!isPassword && res.data?.value) {
        setFlowTarget(res.data.value);
      }

      setModalType("otp");
    } catch (err) {
      const validationMsg = Object.values(err.response?.data?.errors || {}).flat().join(" ");
      const msg =
        err.response?.status === 429
          ? "Too many requests. Please wait a moment before trying again."
          : validationMsg ||
            err.response?.data?.message ||
            "Failed to request verification code. Please try again later.";
      setToast({ type: "error", message: msg });
      closeModals();
    } finally {
      setModalLoading(false);
    }
  };

  const initiateFlow = async (context) => {
    setFlowContext(context);
    if (context === "password") {
      const target = guardian?.email || guardian?.tel || "";
      setFlowTarget(target);
      await requestOTP("password", target);
    } else {
      setModalType("input");
    }
  };

  const handleContactInputSubmit = async (newContactValue) => {
    setFlowTarget(newContactValue);
    await requestOTP(flowContext, newContactValue);
  };

  const handleVerifyOTP = async (code) => {
    if (modalLoading) return;
    setModalLoading(true);
    setOtpToken(code);

    try {
      if (flowContext === "password") {
        setModalType("password");
      } else {
        const confirmRes = await axios.post(
          `${API_BASE_URL}/api/guardians/contact/change/confirm`,
          {
            otp: code,
            type: flowContext,
            value: flowTarget,
          },
          {
            headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          }
        );

        const updatedGuardian = confirmRes.data?.guardian;
        if (updatedGuardian) {
          syncGuardianState(updatedGuardian);
        } else {
          const key = flowContext === "email" ? "email" : "tel";
          const verifiedKey = flowContext === "email" ? "email_verified_at" : "tel_verified_at";
          syncGuardianState({
            ...(guardian || {}),
            [key]: confirmRes.data?.new_value || flowTarget,
            [verifiedKey]: confirmRes.data?.verified_at || new Date().toISOString(),
          });
        }

        setModalTitle(`${flowContext === "email" ? "Email" : "Phone"} Verification`);
        setModalMessage(
          `${flowContext === "email" ? "Email" : "Phone Number"} successfully verified`
        );
        setModalType("success");
      }
    } catch (err) {
      const validationMsg = Object.values(err.response?.data?.errors || {}).flat().join(" ");
      setToast({
        type: "error",
        message: validationMsg || err.response?.data?.message || "Invalid verification code. Please try again.",
      });
    } finally {
      setModalLoading(false);
    }
  };

  const handleSavePassword = async ({ password, confirmPassword }) => {
    if (modalLoading) return;
    setModalLoading(true);
    try {
      const target = flowTarget || guardian?.email || guardian?.tel || "";
      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target);
      const payload = {
        otp: otpToken,
        password,
        confirmPassword,
        ...(isEmail ? { email: target } : { tel: target }),
      };

      await axios.post(`${API_BASE_URL}/api/guardians/change-password`, payload, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      });

      setModalTitle("Password Update");
      setModalMessage("Password successfully changed");
      setModalType("success");
    } catch (error) {
      const validationMsg = Object.values(error.response?.data?.errors || {}).flat().join(" ");
      setToast({
        type: "error",
        message:
          validationMsg ||
          error.response?.data?.message ||
          "Failed to change password. Ensure OTP is correct.",
      });
    } finally {
      setModalLoading(false);
    }
  };

  const fullName =
    guardian?.firstname || guardian?.surname
      ? `${guardian?.firstname || ""} ${guardian?.middlename || ""} ${guardian?.surname || ""}`
          .replace(/\s+/g, " ")
          .trim()
      : "Guardian";

  return (
    <GuardianDashboardLayout pageTitle="Settings" guardianData={guardian}>
      {toast && (
        <div
          role="status"
          className={`fixed top-5 left-1/2 -translate-x-1/2 z-[120] px-6 py-4 rounded-2xl shadow-2xl text-white ${
            toast.type === "success" ? "bg-[#76D287]" : "bg-[#E83831]"
          }`}
        >
          <p className="font-bold text-sm">{toast.message}</p>
        </div>
      )}

      <ContactInputModal
        isOpen={modalType === "input"}
        onClose={closeModals}
        type={flowContext}
        onSubmit={handleContactInputSubmit}
        loading={modalLoading}
      />
      <OTPModal
        isOpen={modalType === "otp"}
        onClose={closeModals}
        contactType={
          flowContext === "password"
            ? "registered address"
            : flowContext === "email"
            ? "email"
            : "phone number"
        }
        onVerify={handleVerifyOTP}
        loading={modalLoading}
        onResend={() => requestOTP(flowContext, flowTarget)}
      />
      <PasswordChangeModal
        isOpen={modalType === "password"}
        onClose={closeModals}
        onSave={handleSavePassword}
        loading={modalLoading}
      />
      <SuccessModal
        isOpen={modalType === "success"}
        onClose={closeModals}
        title={modalTitle}
        message={modalMessage}
      />

      <div className="max-w-5xl mx-auto w-full">
        <div className="mb-6">
          <h1 className="text-2xl font-black text-[#09314F] dark:text-white tracking-tight">
            Account Settings
          </h1>
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mt-1">
            Manage your guardian profile, email, phone number, and password
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Main Settings Column */}
          <div className="lg:col-span-2 w-full">
            {activeView === "menu" ? (
              <div className="space-y-3 md:space-y-4">
                <button
                  type="button"
                  onClick={() => setActiveView("edit_profile")}
                  className="w-full flex items-center justify-between p-4 md:p-5 bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 hover:shadow-md transition-all group cursor-pointer"
                >
                  <div className="flex items-center gap-3 md:gap-4">
                    <div className="p-2.5 md:p-3 rounded-full bg-blue-50 text-[#09314F] dark:bg-gray-700 dark:text-blue-400 group-hover:bg-[#09314F] group-hover:text-white transition-colors">
                      <PencilSquareIcon className="w-5 h-5 md:w-6 md:h-6" />
                    </div>
                    <div className="text-left">
                      <span className="font-bold text-gray-800 dark:text-white text-sm md:text-lg block">
                        Edit Profile
                      </span>
                      <span className="text-xs text-gray-400">
                        Update your photo, name, gender, date of birth, location and address
                      </span>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => initiateFlow("email")}
                  className="w-full flex items-center justify-between p-4 md:p-5 bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 hover:shadow-md transition-all group cursor-pointer"
                >
                  <div className="flex items-center gap-3 md:gap-4 min-w-0">
                    <div className="p-2.5 md:p-3 rounded-full bg-blue-50 text-[#09314F] dark:bg-gray-700 dark:text-blue-400 group-hover:bg-[#09314F] group-hover:text-white transition-colors shrink-0">
                      <EnvelopeIcon className="w-5 h-5 md:w-6 md:h-6" />
                    </div>
                    <div className="text-left min-w-0">
                      <span className="font-bold text-gray-800 dark:text-white text-sm md:text-lg block">
                        Edit Email Address
                      </span>
                      <span className="text-xs text-gray-400 truncate block">
                        {guardian?.email || "Not set"}
                      </span>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => initiateFlow("phone")}
                  className="w-full flex items-center justify-between p-4 md:p-5 bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 hover:shadow-md transition-all group cursor-pointer"
                >
                  <div className="flex items-center gap-3 md:gap-4 min-w-0">
                    <div className="p-2.5 md:p-3 rounded-full bg-blue-50 text-[#09314F] dark:bg-gray-700 dark:text-blue-400 group-hover:bg-[#09314F] group-hover:text-white transition-colors shrink-0">
                      <PhoneIcon className="w-5 h-5 md:w-6 md:h-6" />
                    </div>
                    <div className="text-left min-w-0">
                      <span className="font-bold text-gray-800 dark:text-white text-sm md:text-lg block">
                        Edit Phone Number
                      </span>
                      <span className="text-xs text-gray-400 block">
                        {guardian?.tel || "Not set"}
                      </span>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => initiateFlow("password")}
                  className="w-full flex items-center justify-between p-4 md:p-5 bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 hover:shadow-md transition-all group cursor-pointer"
                >
                  <div className="flex items-center gap-3 md:gap-4">
                    <div className="p-2.5 md:p-3 rounded-full bg-blue-50 text-[#09314F] dark:bg-gray-700 dark:text-blue-400 group-hover:bg-[#09314F] group-hover:text-white transition-colors">
                      <KeyIcon className="w-5 h-5 md:w-6 md:h-6" />
                    </div>
                    <div className="text-left">
                      <span className="font-bold text-gray-800 dark:text-white text-sm md:text-lg block">
                        Change Password
                      </span>
                      <span className="text-xs text-gray-400">
                        Verify via OTP and set a new password
                      </span>
                    </div>
                  </div>
                </button>
              </div>
            ) : (
              <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm">
                <button
                  type="button"
                  onClick={() => setActiveView("menu")}
                  className="flex items-center gap-2 text-gray-500 hover:text-[#09314F] dark:hover:text-white transition-colors mb-6 text-sm font-medium cursor-pointer"
                >
                  <ChevronLeftIcon className="w-4 h-4" />
                  Back / <span className="text-[#09314F] dark:text-white font-bold">Edit Profile</span>
                </button>

                <form
                  aria-label="Edit guardian profile"
                  onSubmit={handleProfileSubmit}
                  className="space-y-6"
                >
                  <div className="flex flex-col mb-4">
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Profile Picture
                    </label>
                    <div className="flex items-center gap-4">
                      <div className="w-20 h-20 rounded-full bg-gray-200 dark:bg-gray-700 border-2 border-dashed border-gray-300 dark:border-gray-600 overflow-hidden flex-shrink-0">
                        {previewImage ? (
                          <img
                            src={previewImage}
                            alt="Guardian profile preview"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#09314F] dark:text-[#C5A97A] font-black text-2xl">
                            {guardian?.firstname?.[0]?.toUpperCase() || "G"}
                          </div>
                        )}
                      </div>
                      <input
                        type="file"
                        name="profile_picture"
                        aria-label="Upload Profile Picture"
                        accept="image/*"
                        onChange={handleFileChange}
                        className="text-sm text-gray-500 dark:text-gray-300 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-[#09314F] hover:file:bg-blue-100 cursor-pointer"
                      />
                    </div>
                    {errors.profile_picture && (
                      <p className="text-red-500 text-xs mt-1">{errors.profile_picture[0]}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <GuardianInputField
                      label="First Name"
                      name="firstname"
                      placeholder="Enter first name"
                      formData={formData}
                      handleInputChange={handleInputChange}
                      errors={errors}
                    />
                    <GuardianInputField
                      label="Middle Name"
                      name="middlename"
                      placeholder="Enter middle name (optional)"
                      formData={formData}
                      handleInputChange={handleInputChange}
                      errors={errors}
                    />
                  </div>

                  <GuardianInputField
                    label="Last Name"
                    name="surname"
                    placeholder="Enter last name"
                    formData={formData}
                    handleInputChange={handleInputChange}
                    errors={errors}
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="mb-4">
                      <label
                        htmlFor="guardian-gender"
                        className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                      >
                        Gender
                      </label>
                      <select
                        id="guardian-gender"
                        name="gender"
                        value={formData.gender}
                        onChange={handleInputChange}
                        className={`w-full px-4 py-3 rounded-xl border ${
                          errors.gender ? "border-red-500" : "border-gray-200 dark:border-gray-700"
                        } bg-white dark:bg-gray-900 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-[#09314F] dark:focus:ring-blue-500 transition-all`}
                      >
                        <option value="">Select gender</option>
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                        <option value="others">Others</option>
                      </select>
                      {errors.gender && (
                        <p className="text-red-500 text-xs mt-1">{errors.gender[0]}</p>
                      )}
                    </div>

                    <GuardianInputField
                      label="Date of Birth"
                      name="date_of_birth"
                      type="date"
                      placeholder="YYYY-MM-DD"
                      formData={formData}
                      handleInputChange={handleInputChange}
                      errors={errors}
                    />
                  </div>

                  <GuardianInputField
                    label="Address (e.g. 12 Bode Thomas, Surulere)"
                    name="address"
                    placeholder="Enter your full street address"
                    formData={formData}
                    handleInputChange={handleInputChange}
                    errors={errors}
                  />

                  <GuardianInputField
                    label="Location (e.g. Lagos, Nigeria)"
                    name="location"
                    placeholder="Enter your city and country"
                    formData={formData}
                    handleInputChange={handleInputChange}
                    errors={errors}
                  />

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={loading || fetchingProfile}
                      className={`w-full py-4 rounded-xl font-bold text-white shadow-lg transition-all ${
                        loading || fetchingProfile
                          ? "bg-gray-400 cursor-not-allowed"
                          : "bg-[#09314F] hover:bg-[#072439] active:scale-[0.99] cursor-pointer"
                      }`}
                    >
                      {loading ? "Saving changes..." : "Save"}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>

          {/* Profile Preview Card (Mirrors Student SettingsSidebar) */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm flex flex-col items-center text-center">
            <div className="w-40 h-44 rounded-[20px] overflow-hidden bg-gray-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 mb-4 flex items-center justify-center">
              {previewImage ? (
                <img
                  src={previewImage}
                  alt={fullName}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#09314F] to-[#1a517c] text-[#C5A97A] text-4xl font-black">
                  {guardian?.firstname?.[0]?.toUpperCase() || "G"}
                </div>
              )}
            </div>
            <h2 className="text-lg font-black text-[#09314F] dark:text-white">{fullName}</h2>
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mt-1 break-all">
              {guardian?.email || "No email"}
            </p>
            {guardian?.location && (
              <span className="mt-3 px-3 py-1 rounded-full text-[11px] font-bold bg-blue-50 dark:bg-gray-700 text-[#09314F] dark:text-[#C5A97A]">
                {guardian.location}
              </span>
            )}
          </div>
        </div>
      </div>
    </GuardianDashboardLayout>
  );
}

const GuardianInputField = ({
  label,
  name,
  type = "text",
  placeholder,
  formData,
  handleInputChange,
  errors,
}) => {
  const inputId = `guardian-${name}`;
  return (
    <div className="mb-4">
      <label
        htmlFor={inputId}
        className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
      >
        {label}
      </label>
      <input
        id={inputId}
        type={type}
        name={name}
        value={formData[name]}
        onChange={handleInputChange}
        placeholder={placeholder}
        className={`w-full px-4 py-3 rounded-xl border ${
          errors[name] ? "border-red-500" : "border-gray-200 dark:border-gray-700"
        } bg-white dark:bg-gray-900 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-[#09314F] dark:focus:ring-blue-500 transition-all`}
      />
      {errors[name] && <p className="text-red-500 text-xs mt-1">{errors[name][0]}</p>}
    </div>
  );
};
