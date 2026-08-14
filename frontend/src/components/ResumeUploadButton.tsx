import React, { useRef, useState } from 'react';
import { studentService } from '../services/api';
import { Upload, FileCheck2, RefreshCw, AlertCircle } from 'lucide-react';

/**
 * Drop-in resume upload button.
 *
 * Usage anywhere you have a student id (student portal, student details page):
 *
 *   import { ResumeUploadButton } from '../components/ResumeUploadButton';
 *   ...
 *   <ResumeUploadButton
 *     studentId={student.id}
 *     hasResume={student.resumeUploaded}
 *     onUploaded={(url) => refetch()}   // e.g. invalidate the react-query cache
 *   />
 *
 * Accepts .pdf / .doc / .docx up to 10MB (enforced by the backend too).
 */
export const ResumeUploadButton: React.FC<{
  studentId: string;
  hasResume?: boolean;
  onUploaded?: (url: string) => void;
}> = ({ studentId, hasResume = false, onUploaded }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setDone(false);
    setUploading(true);
    try {
      const url = await studentService.uploadResume(studentId, file);
      setDone(true);
      onUploaded?.(url);
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="inline-flex flex-col items-start gap-1.5">
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.doc,.docx"
        onChange={handleFile}
        className="hidden"
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        className="flex items-center px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-md disabled:opacity-60 transition-colors cursor-pointer"
      >
        {uploading ? (
          <>
            <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
            Uploading...
          </>
        ) : done || hasResume ? (
          <>
            <FileCheck2 className="w-4 h-4 mr-2" />
            {done ? 'Resume Uploaded ✓ — Replace' : 'Replace Resume'}
          </>
        ) : (
          <>
            <Upload className="w-4 h-4 mr-2" />
            Upload Resume
          </>
        )}
      </button>
      {error && (
        <span className="flex items-center text-[11px] text-rose-500 font-medium">
          <AlertCircle className="w-3.5 h-3.5 mr-1" />
          {error}
        </span>
      )}
    </div>
  );
};

export default ResumeUploadButton;
