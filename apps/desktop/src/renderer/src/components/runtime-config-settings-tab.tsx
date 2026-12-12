import type { SettingsIntroductionProps } from "@multica/views/settings";
import { SettingsTab } from "@multica/views/settings";
import { useT } from "@multica/views/i18n";
import { DesktopEndpointSetupPage } from "../pages/endpoint-setup";

/** Reuses the first-run endpoint editor from the desktop Settings surface. */
export function RuntimeConfigSettingsTab({ introduction }: SettingsIntroductionProps = {}) {
  const { t } = useT("settings");
  const runtimeConfig = window.desktopAPI.runtimeConfig;

  return (
    <SettingsTab introduction={introduction}
      title={t(($) => $.desktop.runtime_config.title)}
      description={t(($) => $.desktop.runtime_config.description)}
    >
      {runtimeConfig.ok ? (
        <DesktopEndpointSetupPage
          variant="settings"
          initialApiUrl={runtimeConfig.config.apiUrl}
        />
      ) : (
        <DesktopEndpointSetupPage
          variant="settings"
          initialError={runtimeConfig.error.message}
        />
      )}
    </SettingsTab>
  );
}
