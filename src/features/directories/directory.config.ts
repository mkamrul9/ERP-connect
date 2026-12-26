import { Building2, Package } from 'lucide-react';
import type { DirectoryField } from './directory.types';
export const directoryDefinitions = {
  customers: {
    title: 'Customers',
    singular: 'customer',
    description: 'Customer contacts and opportunities.',
    icon: Building2,
    statuses: ['Lead', 'Negotiation', 'Active', 'Lost'],
    fields: [{
      key: 'company',
      label: 'Company name',
      required: true,
      placeholder: 'e.g. Acme Trading'
    }, {
      key: 'contact',
      label: 'Contact person',
      placeholder: 'Full name'
    }, {
      key: 'email',
      label: 'Email address',
      type: 'email',
      placeholder: 'contact@company.com'
    }, {
      key: 'phone',
      label: 'Phone number',
      type: 'tel',
      placeholder: 'With country code'
    }, {
      key: 'status',
      label: 'Relationship status',
      options: ['Lead', 'Negotiation', 'Active', 'Lost']
    }, {
      key: 'value',
      label: 'Opportunity value',
      type: 'number',
      placeholder: '0'
    }] as DirectoryField[]
  },
  assets: {
    title: 'Inventory',
    singular: 'asset',
    description: 'Track equipment and assignments.',
    icon: Package,
    statuses: ['In use', 'Available', 'In repair', 'Retired'],
    fields: [{
      key: 'item',
      label: 'Asset name',
      required: true,
      placeholder: 'e.g. ThinkPad X1 Carbon'
    }, {
      key: 'category',
      label: 'Category',
      required: true,
      options: ['Laptop', 'Monitor', 'Server', 'Storage', 'Tablet', 'Software', 'Furniture', 'Other']
    }, {
      key: 'assigned_to',
      label: 'Assigned to',
      placeholder: 'Team member or department'
    }, {
      key: 'status',
      label: 'Asset status',
      options: ['Available', 'In use', 'In repair', 'Retired']
    }, {
      key: 'condition',
      label: 'Condition',
      options: ['New', 'Excellent', 'Good', 'Fair', 'Poor']
    }] as DirectoryField[]
  }
};
