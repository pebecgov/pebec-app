'use client';

import React from 'react';
import { Download } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BulkPdfDownloader } from '@/components/Admin/BulkPdfDownloader';
// Public tracker disabled — presence monitor unused for now
// import TrackerPresenceMonitor from '@/components/Admin/TrackerPresenceMonitor';

interface DashboardHeaderProps {
    selectedMetric: string;
    setSelectedMetric: (metric: string) => void;
    mdaFilter: 'all' | 'withData';
    setMdaFilter: (filter: 'all' | 'withData') => void;
    ministryFilter: 'all' | 'ministries-only' | 'without-ministries';
    setMinistryFilter: (filter: 'all' | 'ministries-only' | 'without-ministries') => void;
    dashboardYear: number;
    setDashboardYear: (year: number) => void;
    currentYear: number;
    handleGenerateDashboardPDF: () => void;
    handleGenerateLeaguePDFs?: () => void;
    liveDashboardData: any | undefined;
    processDashboardMdaData: (filter: 'all' | 'withData', ministryFilter: 'all' | 'ministries-only' | 'without-ministries') => any[];
    othersConfig: any;
    penaltyConfig: any;
    bonusConfig?: any;
    efficiencyConfig?: any;
}

export default function DashboardHeader({
    selectedMetric,
    setSelectedMetric,
    mdaFilter,
    setMdaFilter,
    ministryFilter,
    setMinistryFilter,
    dashboardYear,
    setDashboardYear,
    currentYear,
    handleGenerateDashboardPDF,
    handleGenerateLeaguePDFs,
    liveDashboardData,
    processDashboardMdaData,
    othersConfig,
    penaltyConfig,
    bonusConfig,
    efficiencyConfig,
}: DashboardHeaderProps) {
    return (
        <div className="bg-white p-5 sm:p-6 rounded-xl border border-gray-200 shadow-sm">
            <div className="mb-4">
                {/* <div className="mb-4">
                    <TrackerPresenceMonitor />
                </div> */}
                <h2 className="text-lg sm:text-xl font-semibold text-gray-900 mb-1">Dashboard Controls</h2>
                <p className="text-xs sm:text-sm text-gray-600 mb-4">Filter and compare scoring performance by metric, organization type, and year.</p>
                <div className="flex flex-wrap items-center gap-3">
                    <div className="w-[240px]">
                        <p className="text-xs text-gray-500 mb-1">Select Metric</p>
                        <Select value={selectedMetric} onValueChange={setSelectedMetric}>
                            <SelectTrigger>
                                <SelectValue placeholder="Select metric" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="totalScore">Total Score (All Metrics)</SelectItem>
                                <SelectItem value="mysteryShopping">Mystery Shopping</SelectItem>
                                {dashboardYear < 2026 && (
                                    <SelectItem value="sla">Service Level Agreement</SelectItem>
                                )}

                                {dashboardYear < 2026 ? [
                                    <SelectItem key="controversial" value="controversial">Controversial</SelectItem>,
                                    <SelectItem key="innovation" value="innovation">Innovation</SelectItem>,
                                    <SelectItem key="stakeholder" value="stakeholder">Stakeholder Engagement</SelectItem>,
                                    <SelectItem key="transparency" value="transparency">Transparency</SelectItem>,
                                    <SelectItem key="toutingRentseeking" value="toutingRentseeking">Touting & Rentseeking</SelectItem>
                                ] : [
                                    <SelectItem key="efficiency" value="efficiency">Efficiency (SLA + Reporting + Timeliness)</SelectItem>,
                                    ...(Array.isArray(othersConfig)
                                        ? othersConfig.map((item: any) => (
                                            <SelectItem key={`others:${item.itemId}`} value={`others:${item.itemId}`}>
                                                {item.itemName}
                                            </SelectItem>
                                        ))
                                        : []),
                                    <SelectItem key="penalties" value="penalties">Penalties (Dynamic)</SelectItem>,
                                    <SelectItem key="bonuses" value="bonuses">Bonuses (Dynamic)</SelectItem>
                                ]}

                                <SelectItem value="reportGovResolution">Report Gov Resolution</SelectItem>
                                {dashboardYear < 2026 && (
                                    <>
                                        <SelectItem value="monthlyReport">Monthly Report Submission</SelectItem>
                                        <SelectItem value="timeliness">Timeliness</SelectItem>
                                    </>
                                )}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="w-[180px]">
                        <p className="text-xs text-gray-500 mb-1">Filter MDAs</p>
                        <Select value={mdaFilter} onValueChange={(value) => setMdaFilter(value as 'all' | 'withData')}>
                            <SelectTrigger>
                                <SelectValue placeholder="Filter MDAs" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All MDAs</SelectItem>
                                <SelectItem value="withData">MDAs with Data</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="w-[200px]">
                        <p className="text-xs text-gray-500 mb-1">Ministry Filter</p>
                        <Select value={ministryFilter} onValueChange={(value) => setMinistryFilter(value as 'all' | 'ministries-only' | 'without-ministries')}>
                            <SelectTrigger>
                                <SelectValue placeholder="Ministry Filter" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Organizations</SelectItem>
                                <SelectItem value="ministries-only">Ministries Only</SelectItem>
                                <SelectItem value="without-ministries">Exclude Ministries</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="w-[120px]">
                        <p className="text-xs text-gray-500 mb-1">Year</p>
                        <Select value={String(dashboardYear)} onValueChange={(value) => setDashboardYear(Number(value))}>
                            <SelectTrigger>
                                <SelectValue placeholder="Year" />
                            </SelectTrigger>
                            <SelectContent>
                                {[currentYear - 1, currentYear, currentYear + 1].map(year => (
                                    <SelectItem key={year} value={String(year)}>{year}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <button
                        onClick={handleGenerateDashboardPDF}
                        disabled={!liveDashboardData?.data || !Array.isArray(liveDashboardData.data) || liveDashboardData.data.length === 0}
                        className="px-4 py-2 bg-emerald-600 text-white rounded-md hover:bg-emerald-700 disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center gap-2 whitespace-nowrap h-10"
                    >
                        <Download className="h-4 w-4" />
                        Download PDF
                    </button>
                    <button
                        type="button"
                        onClick={handleGenerateLeaguePDFs}
                        disabled={
                            !handleGenerateLeaguePDFs ||
                            !liveDashboardData?.data ||
                            !Array.isArray(liveDashboardData.data) ||
                            liveDashboardData.data.length === 0
                        }
                        className="px-4 py-2 bg-teal-700 text-white rounded-md hover:bg-teal-800 disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center gap-2 whitespace-nowrap h-10"
                        title="Color-coded Rank / MDA / % tables for Total Score, Efficiency, and Mystery Shopping"
                    >
                        <Download className="h-4 w-4" />
                        League PDFs (3)
                    </button>
                    <BulkPdfDownloader
                        mdaData={processDashboardMdaData(mdaFilter, ministryFilter)}
                        year={dashboardYear}
                        othersConfig={othersConfig || []}
                        penaltyConfig={penaltyConfig || []}
                        bonusConfig={bonusConfig || []}
                        efficiencyConfig={efficiencyConfig}
                    />
                </div>
            </div>
         
        </div>
    );
}
