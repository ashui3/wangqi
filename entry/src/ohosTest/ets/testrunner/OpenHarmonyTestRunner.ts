import hilog from '@ohos.hilog';
import TestRunner from '@ohos.application.testRunner';
import abilityDelegatorRegistry from '@ohos.app.ability.abilityDelegatorRegistry';

const TAG = 'OpenHarmonyTestRunner';

let abilityDelegator: object | undefined = undefined;
let abilityDelegatorArguments: object | undefined = undefined;

function onAbilityCreateCallback(): void {
  hilog.info(0x0000, TAG, 'onAbilityCreateCallback');
}

function addAbilityMonitorCallback(err: object): void {
  hilog.info(0x0000, TAG, 'addAbilityMonitorCallback : %{public}s', JSON.stringify(err) ?? '');
}

export default class OpenHarmonyTestRunner implements TestRunner {
  onPrepare(): void {
    hilog.info(0x0000, TAG, 'OpenHarmonyTestRunner onPrepare');
  }

  onRun(): void {
    hilog.info(0x0000, TAG, 'OpenHarmonyTestRunner onRun');
    abilityDelegatorArguments = abilityDelegatorRegistry.getArguments();
    abilityDelegator = abilityDelegatorRegistry.getAbilityDelegator();
    const testAbilityName = `${abilityDelegatorArguments['bundleName']}.TestAbility`;
    const lMonitor: object = {
      abilityName: testAbilityName,
      onAbilityCreate: onAbilityCreateCallback
    };
    abilityDelegator['addAbilityMonitor'](lMonitor, addAbilityMonitorCallback);
    const cmd = `aa start -d 0 -a TestAbility -b ${abilityDelegatorArguments['bundleName']}`;
    const debug = abilityDelegatorArguments['parameters']['-D'];
    const cmdWithDebug = debug === 'true' ? `${cmd} -D` : cmd;
    hilog.info(0x0000, TAG, 'cmd : %{public}s', cmdWithDebug);
    abilityDelegator['executeShellCommand'](cmdWithDebug, (err: object, d: object) => {
      hilog.info(0x0000, TAG, 'executeShellCommand : err : %{public}s', JSON.stringify(err) ?? '');
      hilog.info(0x0000, TAG, 'executeShellCommand : data : %{public}s', d['stdResult'] ?? '');
    });
    hilog.info(0x0000, TAG, 'OpenHarmonyTestRunner onRun end');
  }
}
