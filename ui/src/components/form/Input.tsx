interface InputProp {
  id: string;
  type: string;
  value: string;
  changeValue: (value: string) => void;
}
export default function Input({ id, type, value, changeValue }: InputProp) {
  return (
    <input
      type={type}
      id={id}
      value={value}
      onChange={(e) => changeValue(e.target.value)}
      className="w-full appearance-none bg-white border border-slate-200 text-slate-700 py-2 md:py-2.5 px-3 rounded-lg transition-all cursor-text hover:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 disabled:opacity-50 disabled:bg-slate-50 disabled:cursor-not-allowed"
    />
  );
}
