'use client';

import { useTranslations } from 'next-intl';
import type { DocumentProperty } from '@/lib/api/endpoints/documents';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useDocumentSpace } from '../../context/documentSpace';

const NONE = '__none__';

// One property of a page, edited by its type. A text or number field saves when it loses focus.
export default function DocumentPropertyField({
  property,
  value,
  editable,
  onChange,
}: {
  property: DocumentProperty;
  value: unknown;
  editable: boolean;
  onChange: (value: unknown) => void;
}) {
  const t = useTranslations('documents.properties');
  const people = useDocumentSpace()?.people ?? [];
  const id = `document-property-${property.key}`;
  const shown = value === null || value === undefined ? '' : String(value);

  if (!editable) {
    const person = people.find((one) => one.userId === value);
    return (
      <span className="truncate text-foreground" dir="auto">
        {property.type === 'issue' && shown ? `#${shown}` : (person?.name ?? (shown || t('empty')))}
      </span>
    );
  }

  if (property.type === 'select' || property.type === 'user') {
    const choices =
      property.type === 'select'
        ? property.options.map((option) => ({ value: option, label: option }))
        : people.map((person) => ({ value: person.userId, label: person.name }));
    return (
      <Select value={shown || NONE} onValueChange={(next) => onChange(next === NONE ? null : next)}>
        <SelectTrigger
          id={id}
          size="sm"
          className="h-7 min-w-32 border-none bg-muted/70 shadow-none"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>{t('empty')}</SelectItem>
          {choices.map((choice) => (
            <SelectItem key={choice.value} value={choice.value}>
              <span dir="auto">{choice.label}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  const numeric = property.type === 'number' || property.type === 'issue';
  let inputType = 'text';
  if (numeric) inputType = 'number';
  else if (property.type === 'date') inputType = 'date';
  return (
    <Input
      // A new value from the server resets the field.
      key={shown}
      id={id}
      type={inputType}
      defaultValue={shown}
      placeholder={property.type === 'issue' ? t('issueId') : t('empty')}
      className="h-7 w-48 border-none bg-muted/70 shadow-none"
      dir={property.type === 'text' ? 'auto' : 'ltr'}
      onChange={(event) => {
        if (property.type === 'date') onChange(event.target.value || null);
      }}
      onBlur={(event) => {
        if (property.type === 'date' || event.target.value === shown) return;
        const raw = event.target.value.trim();
        if (raw === '') onChange(null);
        else onChange(numeric ? Number(raw) : raw);
      }}
    />
  );
}
