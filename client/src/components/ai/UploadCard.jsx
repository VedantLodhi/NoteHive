import React, { useState, useRef } from "react";
import { FaCloudUploadAlt, FaFilePdf, FaFileWord, FaSpinner, FaCheckCircle, FaExclamationCircle } from "react-icons/fa";
import { uploadDocument } from "../../services/aiWorkspaceService";

const UploadCard = ({ onUploadSuccess }) => {
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState({ type: "", message: "" });
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      // Validate file extension
      const validExtensions = ["pdf", "docx", "doc"];
      const ext = selectedFile.name.split(".").pop().toLowerCase();
      if (!validExtensions.includes(ext)) {
        setStatus({
          type: "error",
          message: "Unsupported file type. Please upload a PDF, DOC, or DOCX document.",
        });
        setFile(null);
        return;
      }

      // Validate file size (10MB limit)
      if (selectedFile.size > 10 * 1024 * 1024) {
        setStatus({
          type: "error",
          message: "File size exceeds 10MB limit.",
        });
        setFile(null);
        return;
      }

      setFile(selectedFile);
      setStatus({ type: "", message: "" });
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile) {
      fileInputRef.current.files = e.dataTransfer.files;
      handleFileChange({ target: { files: e.dataTransfer.files } });
    }
  };

  const handleUpload = async () => {
    if (!file) return;

    setUploading(true);
    setProgress(0);
    setStatus({ type: "", message: "" });

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await uploadDocument(formData, (percent) => {
        setProgress(percent);
      });

      setStatus({
        type: "success",
        message: `${file.name} uploaded successfully!`,
      });
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      
      // Delay success trigger slightly for smooth transition
      setTimeout(() => {
        if (onUploadSuccess) onUploadSuccess(response.document);
        setStatus({ type: "", message: "" });
      }, 1500);

    } catch (err) {
      console.error(err);
      setStatus({
        type: "error",
        message: err.response?.data?.message || err.message || "Failed to upload document.",
      });
    } finally {
      setUploading(false);
    }
  };

  const getFileIcon = () => {
    if (!file) return <FaCloudUploadAlt className="mx-auto text-3xl text-nh-accent mb-2 transition-transform group-hover:scale-110" />;
    const ext = file.name.split(".").pop().toLowerCase();
    if (ext === "pdf") return <FaFilePdf className="mx-auto text-3xl text-nh-danger mb-2 animate-bounce" />;
    return <FaFileWord className="mx-auto text-3xl text-nh-primary mb-2 animate-bounce" />;
  };

  return (
    <div className="nh-card p-5 flex flex-col justify-between border border-nh-border/30 shadow-nh-soft select-none">
      <div>
        <h3 className="font-display text-lg text-nh-text mb-1 font-bold">Ingest Document</h3>
        <p className="text-xs text-nh-muted mb-4 leading-normal">
          Upload a PDF or DOCX source document to index it in NoteHive's AI search pipeline.
        </p>

        {/* Dropzone Area */}
        <div
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          onClick={() => !uploading && fileInputRef.current?.click()}
          className={`group border border-dashed rounded-nh p-6 text-center cursor-pointer transition-all duration-300 ${
            uploading ? "pointer-events-none opacity-60" : ""
          } ${
            file
              ? "border-nh-accent bg-nh-accent-soft/20 shadow-sm"
              : "border-nh-border/60 hover:border-nh-accent hover:bg-nh-accent-soft/5"
          }`}
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".pdf,.docx,.doc"
            className="hidden"
          />

          {getFileIcon()}

          {file ? (
            <div className="space-y-1">
              <p className="font-bold text-nh-text truncate max-w-[200px] mx-auto text-xs">
                {file.name}
              </p>
              <p className="text-[10px] font-bold text-nh-accent">
                {(file.size / (1024 * 1024)).toFixed(2)} MB
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <p className="font-semibold text-nh-text text-xs">
                Drag & drop document here, or <span className="text-nh-accent underline group-hover:text-nh-primary-deep transition-colors">browse</span>
              </p>
              <p className="text-[9px] text-nh-muted font-medium">
                PDF, DOC, DOCX up to 10MB
              </p>
            </div>
          )}
        </div>

        {/* Upload Progress Bar */}
        {uploading && (
          <div className="mt-8 space-y-2.5 animate-pulse">
            <div className="flex justify-between text-xs font-bold uppercase tracking-wider text-nh-text">
              <span className="flex items-center gap-2">
                <FaSpinner className="animate-spin text-nh-accent" />
                Uploading document to vector labs...
              </span>
              <span className="text-nh-accent">{progress}%</span>
            </div>
            <div className="h-3 w-full bg-nh-surface-2 rounded-full overflow-hidden border border-nh-border/30">
              <div
                className="h-full bg-gradient-to-r from-nh-accent to-nh-primary transition-all duration-300 ease-out rounded-full nh-shimmer"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Notification Status */}
        {status.message && (
          <div
            className={`mt-4 p-4 rounded-nh-sm flex items-start gap-3 border ${
              status.type === "success"
                ? "bg-nh-accent-soft/30 border-nh-success/30 text-nh-success"
                : "bg-nh-danger/10 border-nh-danger/20 text-nh-danger"
            }`}
          >
            {status.type === "success" ? (
              <FaCheckCircle className="shrink-0 mt-0.5" />
            ) : (
              <FaExclamationCircle className="shrink-0 mt-0.5" />
            )}
            <p className="text-sm font-medium">{status.message}</p>
          </div>
        )}
      </div>

      {file && !uploading && (
        <button
          type="button"
          onClick={handleUpload}
          className="nh-btn nh-btn-primary w-full justify-center mt-6"
        >
          Start Ingestion Pipeline
        </button>
      )}
    </div>
  );
};

export default UploadCard;
