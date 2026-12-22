import { InputHTMLAttributes } from "react";

interface DateInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
  id: string; 
}

export default function DateInput({
  className = "",
  label,
  id,
  ...props 
}: DateInputProps) {
  return (
    <div className={`flex flex-col gap-1 md:gap-2 ${className}`}>
      
      <label 
        htmlFor={id} 
        className="ms-1 md:ms-2 text-blue-950 font-bold text-sm md:text-base"
      >
        {label}
      </label>
      
      <input
        type="date"
        id={id}
        name={id}
        className="w-full appearance-none bg-white border border-slate-200 text-slate-700 py-2 md:py-2.5 px-3 rounded-lg transition-all cursor-text hover:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 disabled:opacity-50 disabled:bg-slate-50 disabled:cursor-not-allowed"
        {...props}
      />
    </div>
  );
}