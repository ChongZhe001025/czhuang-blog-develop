import * as React from "react";
import { useEffect } from "react";
import PropTypes from "prop-types";

import { Seo } from "../components/SEO";
import { Layout } from "../components";
import { localizedPath } from "../i18n/LanguageContext";

const LegacyRedirect = ({ pageContext }) => {
    const { title, summary, redirectTo, language } = pageContext;
    const locale = language === "zh" ? "zh" : "en";
    const destination = localizedPath(redirectTo, locale);
    const chinese = locale === "zh";

    useEffect(() => {
        window.location.replace(destination);
    }, [destination]);

    return (
        <Layout>
            <Seo
                title={`${title} | Chongzhe Huang`}
                description={summary}
                pathname={destination}
            >
                <meta httpEquiv="refresh" content={`0;url=${destination}`} />
            </Seo>
            <main className="container work-page">
                <h1>{chinese ? "頁面已移至新位置" : "This page has moved"}</h1>
                <p>
                    {chinese ? "如果頁面沒有自動跳轉，請前往：" : "If you are not redirected automatically, continue to:"}{" "}
                    <a href={destination}>{chinese ? "新版頁面" : "the updated page"}</a>
                </p>
            </main>
        </Layout>
    );
};

LegacyRedirect.propTypes = {
    pageContext: PropTypes.shape({
        title: PropTypes.string.isRequired,
        summary: PropTypes.string,
        redirectTo: PropTypes.string.isRequired,
        language: PropTypes.string.isRequired,
    }).isRequired,
};

export default LegacyRedirect;
