export type DirectoryRecord = {
  id: number;
  [key: string]: string | number;
};
export type DirectoryField = {
  key: string;
  label: string;
  type?: string;
  required?: boolean;
  options?: string[];
  placeholder?: string;
};
