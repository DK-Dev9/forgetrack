import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search, Phone } from 'lucide-react';
import { hrApi } from '../../api/hrApi';
import { useAuth } from '../../context/AuthContext';
import { formatCurrency } from '../commercial/commercialUtils';

export const EmployeesPage: React.FC = () => {
  const { isViewer } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');

  const { data: employees = [], isLoading } = useQuery({
    queryKey: ['hr-employees', search],
    queryFn: () => hrApi.getEmployees({ search: search || undefined }),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Employees</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage workers, monthly/daily wages, Upad (advances), and salary payments.
          </p>
        </div>
        {!isViewer && (
          <Link
            to="/hr/employees/new"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-medium hover:bg-brand-700 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            New Employee
          </Link>
        )}
      </div>

      {/* Search */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 flex items-center gap-3">
        <Search className="w-4 h-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search employees by name, code, department, or phone..."
          className="flex-1 text-sm bg-transparent focus:outline-none text-slate-800 placeholder-slate-400"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3 text-right">Base Wage</th>
                <th className="px-4 py-3 text-right">Pending Upad</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    Loading employees...
                  </td>
                </tr>
              ) : employees.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    No employees found. Click "New Employee" to add your first worker.
                  </td>
                </tr>
              ) : (
                employees.map((emp) => {
                  const hasUpad = Number(emp.pending_upad) > 0;
                  return (
                    <tr
                      key={emp.id}
                      onClick={() => navigate(`/hr/employees/${emp.id}`)}
                      className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-brand-600">
                        {emp.code}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{emp.full_name}</div>
                        <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                          {emp.designation && <span>{emp.designation}</span>}
                          {emp.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3 h-3 text-slate-400" /> {emp.phone}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{emp.department || '—'}</td>
                      <td className="px-4 py-3 text-right font-medium text-slate-900">
                        {formatCurrency(emp.base_salary)}
                        <span className="text-[10px] text-slate-400 ml-1">
                          /{emp.wage_type === 'DAILY' ? 'day' : 'mo'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">
                        <span className={hasUpad ? 'text-amber-700' : 'text-slate-400'}>
                          {formatCurrency(emp.pending_upad)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                            emp.is_active
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border-slate-200'
                          }`}
                        >
                          {emp.is_active ? 'Active' : 'Archived'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
