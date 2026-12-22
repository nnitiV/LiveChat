import Input from "./Input";

interface FormFieldProps {
  label: string;
  id: string;
  type: string;
  value: string;
  changeValue: (value: string) => void;
  className?: string;
}
export default function TextInputDiv({
  label,
  id,
  type,
  value,
  changeValue,
  className
}: FormFieldProps) {
  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <label htmlFor={id} className="font-bold">
        {label}
      </label>
      <Input value={value} changeValue={changeValue} id={id} type={type} />
    </div>
  );
}
